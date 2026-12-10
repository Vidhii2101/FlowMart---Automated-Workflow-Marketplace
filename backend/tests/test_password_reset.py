"""Forgot password: reset email, link checks, and changing the password."""

import re
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.security import hash_password, verify_password
from app.database.connection import Base, get_db
from app.main import app
from app.models import LoginOtp, PasswordResetToken, User
from app.services import auth_service, email_service

client = TestClient(app)


@pytest.fixture
def db(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False)
    app.dependency_overrides[get_db] = lambda: Session()
    for name, value in {"password_reset_expire_minutes": 30, "password_reset_resend_seconds": 60,
                        "frontend_url": "http://app.test"}.items():
        monkeypatch.setattr(settings, name, value)
    session = Session()
    session.add(User(name="Asha", email="asha@example.com", password=hash_password("OldPassword1"),
                     role="buyer", email_verified=True))
    session.commit()
    yield session
    session.close()
    app.dependency_overrides.clear()


@pytest.fixture
def outbox(monkeypatch):
    sent = []
    monkeypatch.setattr(email_service, "send_password_reset_email", lambda to, name, link: sent.append((to, link)))
    return sent


def token(link):
    assert link.startswith("http://app.test/reset-password?token=")
    return re.search(r"token=([^&]+)", link).group(1)


def forgot(email="asha@example.com"):
    r = client.post("/auth/forgot-password", json={"email": email})
    assert r.status_code == 200
    return r.json()


def allow_resend(db):
    db.query(PasswordResetToken).update({PasswordResetToken.created_at: auth_service._now() - timedelta(seconds=120)})
    db.commit()


def test_sends_reset_link_without_exposing_token(db, outbox):
    body = forgot()
    assert "demo_token" not in body and "token" not in body
    assert outbox[0][0] == "asha@example.com"
    stored = db.query(PasswordResetToken).one()
    assert token(outbox[0][1]) not in stored.token_hash


def test_unknown_email_gets_same_answer(db, outbox):
    assert forgot("nobody@example.com")["message"] == forgot()["message"]
    assert len(outbox) == 1


def test_reset_changes_password_and_link_works_once(db, outbox):
    forgot()
    t = token(outbox[0][1])
    assert client.post("/auth/reset-password/check", json={"token": t}).json()["valid"] is True
    r = client.post("/auth/reset-password", json={"token": t, "password": "NewPassword9"})
    assert r.status_code == 200
    db.expire_all()
    user = db.query(User).one()
    assert verify_password("NewPassword9", user.password) and not verify_password("OldPassword1", user.password)
    again = client.post("/auth/reset-password", json={"token": t, "password": "Another1234"})
    assert again.status_code == 400 and again.json()["detail"]["code"] == "invalid_token"
    # The new password logs in (the login code step follows).
    assert client.post("/auth/login", json={"email": "asha@example.com", "password": "NewPassword9"}).status_code == 200


def test_expired_link(db, outbox):
    forgot()
    db.query(PasswordResetToken).update({PasswordResetToken.expires_at: auth_service._now() - timedelta(minutes=1)})
    db.commit()
    t = token(outbox[0][1])
    assert client.post("/auth/reset-password/check", json={"token": t}).json()["detail"]["code"] == "expired_token"
    assert client.post("/auth/reset-password", json={"token": t, "password": "NewPassword9"}).status_code == 400


def test_new_request_replaces_old_link_and_cooldown(db, outbox):
    forgot()
    forgot()  # within the cooldown: no second email
    assert len(outbox) == 1
    allow_resend(db)
    forgot()
    old, new = token(outbox[0][1]), token(outbox[1][1])
    assert client.post("/auth/reset-password", json={"token": old, "password": "NewPassword9"}).status_code == 400
    assert client.post("/auth/reset-password", json={"token": new, "password": "NewPassword9"}).status_code == 200


def test_short_password_rejected(db, outbox):
    forgot()
    r = client.post("/auth/reset-password", json={"token": token(outbox[0][1]), "password": "short"})
    assert r.status_code == 422


def test_reset_verifies_email_and_clears_pending_login_code(db, outbox):
    user = db.query(User).one()
    user.email_verified = False
    db.add(LoginOtp(user_id=user.id, challenge_hash="c" * 64, otp_hash="o" * 64,
                    expires_at=auth_service._now() + timedelta(minutes=5), last_sent_at=auth_service._now()))
    db.commit()
    forgot()
    client.post("/auth/reset-password", json={"token": token(outbox[0][1]), "password": "NewPassword9"})
    db.expire_all()
    assert db.query(User).one().email_verified is True
    assert db.query(LoginOtp).count() == 0


def test_google_only_account_can_set_a_password(db, outbox):
    db.add(User(name="G", email="g@example.com", password=None, role="buyer", auth_provider="google", email_verified=True))
    db.commit()
    forgot("g@example.com")
    assert client.post("/auth/reset-password", json={"token": token(outbox[0][1]), "password": "NewPassword9"}).status_code == 200
