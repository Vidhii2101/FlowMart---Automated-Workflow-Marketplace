"""Email verification on sign-up and the one-time code step at login."""

import re
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.database.connection import Base, get_db
from app.main import app
from app.models import LoginOtp, User
from app.services import auth_service, email_service

client = TestClient(app)
PASSWORD = "Password123"


@pytest.fixture
def db(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False)
    app.dependency_overrides[get_db] = lambda: Session()
    for name, value in {"login_otp_expire_minutes": 10, "login_otp_resend_seconds": 30, "login_otp_max_attempts": 5,
                        "email_verification_expire_hours": 24, "verification_resend_seconds": 60,
                        "frontend_url": "http://app.test"}.items():
        monkeypatch.setattr(settings, name, value)
    session = Session()
    yield session
    session.close()
    app.dependency_overrides.clear()


@pytest.fixture
def outbox(monkeypatch):
    sent = []
    monkeypatch.setattr(email_service, "send_verification_email", lambda to, name, link: sent.append(("verify", to, link)))
    monkeypatch.setattr(email_service, "send_login_otp_email", lambda to, name, otp: sent.append(("otp", to, otp)))
    return sent


def register(email="new@example.com"):
    r = client.post("/auth/register", json={"name": "New User", "email": email, "password": PASSWORD})
    assert r.status_code == 201, r.text
    return r.json()


def token_from(link):
    assert link.startswith("http://app.test/verify-email?token=")
    return re.search(r"token=([^&]+)", link).group(1)


def login(email="new@example.com", password=PASSWORD):
    return client.post("/auth/login", json={"email": email, "password": password})


def verified_user(outbox):
    register()
    client.post("/auth/verify-email", json={"token": token_from(outbox[-1][2])})


def backdate(db, seconds):
    row = db.query(LoginOtp).one()
    row.last_sent_at = row.last_sent_at - timedelta(seconds=seconds)
    db.commit()


# --- Registration and verification -----------------------------------------

def test_register_sends_link_and_blocks_login(db, outbox):
    body = register()
    assert body["verification_email_sent"] is True and body["user"]["email_verified"] is False
    assert outbox[0][0] == "verify" and outbox[0][1] == "new@example.com"
    r = login()
    assert r.status_code == 403 and r.json()["detail"]["code"] == "email_not_verified"


def test_verify_email_then_login_gets_otp(db, outbox):
    register()
    r = client.post("/auth/verify-email", json={"token": token_from(outbox[0][2])})
    assert r.status_code == 200
    assert db.query(User).one().email_verified is True
    # Opening the link again is harmless.
    assert client.post("/auth/verify-email", json={"token": token_from(outbox[0][2])}).status_code == 200
    assert login().json()["otp_required"] is True


def test_bad_and_expired_links(db, outbox):
    register()
    assert client.post("/auth/verify-email", json={"token": "x" * 40}).json()["detail"]["code"] == "invalid_token"
    from app.models import EmailVerificationToken
    tok = db.query(EmailVerificationToken).one()
    tok.expires_at = auth_service._now() - timedelta(minutes=1)
    db.commit()
    assert client.post("/auth/verify-email", json={"token": token_from(outbox[0][2])}).json()["detail"]["code"] == "expired_token"


def test_resend_verification_replaces_link(db, outbox):
    register()
    from app.models import EmailVerificationToken
    db.query(EmailVerificationToken).update({EmailVerificationToken.created_at: auth_service._now() - timedelta(seconds=120)})
    db.commit()
    assert client.post("/auth/resend-verification", json={"email": "new@example.com"}).status_code == 200
    assert len(outbox) == 2
    old, new = token_from(outbox[0][2]), token_from(outbox[1][2])
    assert client.post("/auth/verify-email", json={"token": old}).json()["detail"]["code"] == "invalid_token"
    assert client.post("/auth/verify-email", json={"token": new}).status_code == 200


def test_resend_verification_cooldown_and_unknown_email(db, outbox):
    register()
    r = client.post("/auth/resend-verification", json={"email": "new@example.com"})
    assert r.status_code == 200 and len(outbox) == 1 and r.json()["resend_in"] > 0
    assert client.post("/auth/resend-verification", json={"email": "nobody@example.com"}).status_code == 200


# --- Login code -------------------------------------------------------------

def test_wrong_password_sends_no_code(db, outbox):
    verified_user(outbox)
    assert login(password="Wrong12345").status_code == 401
    assert [m for m in outbox if m[0] == "otp"] == []


def test_otp_login_flow(db, outbox):
    verified_user(outbox)
    challenge = login().json()
    assert challenge["expires_in"] == 600 and challenge["resend_in"] == 30 and "*" in challenge["email"]
    otp = outbox[-1][2]
    assert re.fullmatch(r"\d{6}", otp)
    r = client.post("/auth/login/verify-otp", json={"challenge_id": challenge["challenge_id"], "otp": otp})
    assert r.status_code == 200 and r.json()["access_token"] and r.json()["user"]["email"] == "new@example.com"
    # A code works only once.
    again = client.post("/auth/login/verify-otp", json={"challenge_id": challenge["challenge_id"], "otp": otp})
    assert again.json()["detail"]["code"] == "login_expired"


def test_resend_waits_30s_and_old_code_stops_working(db, outbox):
    verified_user(outbox)
    cid = login().json()["challenge_id"]
    first = outbox[-1][2]
    r = client.post("/auth/login/resend-otp", json={"challenge_id": cid})
    assert r.status_code == 429 and r.json()["detail"]["code"] == "resend_too_soon"

    backdate(db, 31)
    assert client.post("/auth/login/resend-otp", json={"challenge_id": cid}).status_code == 200
    second = outbox[-1][2]
    if first != second:  # 1-in-a-million chance they match
        bad = client.post("/auth/login/verify-otp", json={"challenge_id": cid, "otp": first})
        assert bad.json()["detail"]["code"] == "invalid_otp"
    assert client.post("/auth/login/verify-otp", json={"challenge_id": cid, "otp": second}).status_code == 200


def test_new_login_replaces_previous_code(db, outbox):
    verified_user(outbox)
    first_cid = login().json()["challenge_id"]
    first_otp = outbox[-1][2]
    login()
    r = client.post("/auth/login/verify-otp", json={"challenge_id": first_cid, "otp": first_otp})
    assert r.json()["detail"]["code"] == "login_expired"


def test_otp_expires_after_10_minutes(db, outbox):
    verified_user(outbox)
    cid = login().json()["challenge_id"]
    row = db.query(LoginOtp).one()
    row.expires_at = auth_service._now() - timedelta(seconds=1)
    db.commit()
    r = client.post("/auth/login/verify-otp", json={"challenge_id": cid, "otp": outbox[-1][2]})
    assert r.json()["detail"]["code"] == "otp_expired"


def test_too_many_wrong_codes(db, outbox):
    verified_user(outbox)
    cid = login().json()["challenge_id"]
    real = outbox[-1][2]
    wrong = "000000" if real != "000000" else "111111"
    for left in (4, 3, 2, 1):
        assert client.post("/auth/login/verify-otp", json={"challenge_id": cid, "otp": wrong}).json()["detail"]["attempts_left"] == left
    assert client.post("/auth/login/verify-otp", json={"challenge_id": cid, "otp": wrong}).json()["detail"]["code"] == "login_expired"
    assert client.post("/auth/login/verify-otp", json={"challenge_id": cid, "otp": real}).json()["detail"]["code"] == "login_expired"


def test_otp_is_stored_hashed(db, outbox):
    verified_user(outbox)
    cid = login().json()["challenge_id"]
    row = db.query(LoginOtp).one()
    assert outbox[-1][2] not in row.otp_hash and cid not in row.challenge_hash
