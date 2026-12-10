"""Razorpay purchase flow: checkout, verify, failures and webhooks (Razorpay API mocked)."""

import hashlib
import hmac
import json

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.security import create_access_token
from app.database.connection import Base, get_db
from app.main import app
from app.models import Order, Payment, User, Workflow
from app.services import payment_service

KEY_SECRET = "test_key_secret"
WEBHOOK_SECRET = "test_webhook_secret"


@pytest.fixture
def db_session(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False)

    def override():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override
    monkeypatch.setattr(settings, "razorpay_key_id", "rzp_test_key")
    monkeypatch.setattr(settings, "razorpay_key_secret", KEY_SECRET)
    monkeypatch.setattr(settings, "razorpay_webhook_secret", WEBHOOK_SECRET)
    db = Session()
    yield db
    db.close()
    app.dependency_overrides.clear()


@pytest.fixture
def setup(db_session):
    user = User(name="Buyer", email="buyer@example.com", role="buyer")
    paid = Workflow(name="Paid", description="d", category="c", price=499, status="published")
    free = Workflow(name="Free", description="d", category="c", price=0, status="published")
    db_session.add_all([user, paid, free])
    db_session.commit()
    token = create_access_token({"user_id": user.id, "role": "buyer", "sub": user.email})
    return {"user": user, "paid": paid, "free": free, "headers": {"Authorization": f"Bearer {token}"}}


@pytest.fixture
def rzp(monkeypatch):
    """Fake Razorpay API: records created orders and serves payments."""
    state = {"orders": [], "payments": {}}

    def create(amount_paise, currency, receipt, notes):
        rid = f"order_rzp_{len(state['orders']) + 1}"
        state["orders"].append({"id": rid, "amount": amount_paise, "currency": currency})
        return {"id": rid}

    monkeypatch.setattr(payment_service, "create_razorpay_order", create)
    monkeypatch.setattr(payment_service, "fetch_payment", lambda pid: state["payments"][pid])
    return state


client = TestClient(app)


def sign(*parts):
    return hmac.new(KEY_SECRET.encode(), "|".join(parts).encode(), hashlib.sha256).hexdigest()


def checkout(setup, workflow="paid"):
    r = client.post(f"/orders/workflows/{setup[workflow].id}/checkout", headers=setup["headers"])
    assert r.status_code == 200, r.text
    return r.json()


def captured(rzp, data, pid="pay_1", amount=None):
    rzp["payments"][pid] = {"id": pid, "order_id": data["razorpay_order_id"], "status": "captured",
                            "amount": amount or data["amount"], "currency": "INR", "method": "upi"}


def verify(setup, data, pid="pay_1", signature=None):
    return client.post(f"/orders/{data['order_id']}/verify", headers=setup["headers"], json={
        "razorpay_order_id": data["razorpay_order_id"], "razorpay_payment_id": pid,
        "razorpay_signature": signature or sign(data["razorpay_order_id"], pid),
    })


def webhook(event, event_id="evt_1", secret=WEBHOOK_SECRET):
    raw = json.dumps(event).encode()
    sig = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return client.post("/payments/razorpay/webhook", content=raw,
                       headers={"X-Razorpay-Signature": sig, "X-Razorpay-Event-Id": event_id,
                                "Content-Type": "application/json"})


def owns(setup, workflow="paid"):
    return client.get(f"/my/workflows/{setup[workflow].id}", headers=setup["headers"]).status_code != 404


def test_checkout_creates_pending_order_without_access(setup, rzp):
    data = checkout(setup)
    assert data["requires_payment"] and data["amount"] == 49900 and data["key_id"] == "rzp_test_key"
    assert data["prefill"]["email"] == "buyer@example.com"
    assert client.get("/orders/me", headers=setup["headers"]).json()[0]["status"] == "pending"
    assert client.get("/my/workflows", headers=setup["headers"]).json() == []


def test_free_workflow_skips_razorpay(setup, rzp):
    data = checkout(setup, "free")
    assert data == {**data, "requires_payment": False, "status": "completed"}
    assert rzp["orders"] == []


def test_verify_completes_order_and_is_idempotent(setup, rzp, db_session):
    data = checkout(setup)
    captured(rzp, data)
    r = verify(setup, data)
    assert r.status_code == 200 and r.json()["status"] == "completed" and r.json()["paid_at"]
    assert verify(setup, data).status_code == 200
    payment = db_session.query(Payment).one()
    assert payment.status == "captured" and payment.razorpay_payment_id == "pay_1"
    assert len(client.get("/my/workflows", headers=setup["headers"]).json()) == 1
    assert client.post(f"/orders/workflows/{setup['paid'].id}/checkout", headers=setup["headers"]).status_code == 409


def test_bad_signature_rejected(setup, rzp):
    data = checkout(setup)
    captured(rzp, data)
    assert verify(setup, data, signature="0" * 64).status_code == 400
    assert client.get("/orders/me", headers=setup["headers"]).json()[0]["status"] == "pending"


def test_amount_mismatch_rejected(setup, rzp):
    data = checkout(setup)
    captured(rzp, data, amount=100)
    assert verify(setup, data).status_code == 400


def test_other_user_cannot_verify(setup, rzp, db_session):
    data = checkout(setup)
    captured(rzp, data)
    other = User(name="Other", email="o@example.com", role="buyer")
    db_session.add(other)
    db_session.commit()
    headers = {"Authorization": f"Bearer {create_access_token({'user_id': other.id, 'role': 'buyer'})}"}
    r = client.post(f"/orders/{data['order_id']}/verify", headers=headers, json={
        "razorpay_order_id": data["razorpay_order_id"], "razorpay_payment_id": "pay_1",
        "razorpay_signature": sign(data["razorpay_order_id"], "pay_1")})
    assert r.status_code == 404


def test_failure_then_retry(setup, rzp):
    data = checkout(setup)
    r = client.post(f"/orders/{data['order_id']}/payment-failed", headers=setup["headers"], json={
        "razorpay_order_id": data["razorpay_order_id"], "razorpay_payment_id": "pay_bad",
        "error_code": "BAD_REQUEST_ERROR", "error_description": "Card declined"})
    assert r.json()["status"] == "failed"
    retry = checkout(setup)
    assert retry["order_id"] == data["order_id"] and retry["razorpay_order_id"] != data["razorpay_order_id"]
    captured(rzp, retry, pid="pay_2")
    assert verify(setup, retry, pid="pay_2").json()["status"] == "completed"


def test_webhook_completes_order_and_dedupes(setup, rzp):
    data = checkout(setup)
    entity = {"id": "pay_9", "order_id": data["razorpay_order_id"], "status": "captured",
              "amount": data["amount"], "currency": "INR", "method": "card"}
    event = {"event": "payment.captured", "payload": {"payment": {"entity": entity}}}
    assert webhook(event).json() == {"status": "paid"}
    assert webhook(event).json() == {"status": "duplicate"}
    assert owns(setup)
    # The browser's verify arriving afterwards is still fine.
    rzp["payments"]["pay_9"] = entity
    assert verify(setup, data, pid="pay_9").json()["status"] == "completed"


def test_webhook_bad_signature(setup, rzp):
    assert webhook({"event": "payment.captured"}, secret="wrong").status_code == 400


def test_refund_webhook_revokes_access(setup, rzp):
    data = checkout(setup)
    captured(rzp, data)
    verify(setup, data)
    event = {"event": "refund.processed", "payload": {
        "refund": {"entity": {"id": "rfnd_1", "payment_id": "pay_1", "amount": data["amount"]}},
        "payment": {"entity": {"id": "pay_1", "amount_refunded": data["amount"]}}}}
    assert webhook(event, event_id="evt_r").json() == {"status": "refund_recorded"}
    assert client.get("/orders/me", headers=setup["headers"]).json()[0]["status"] == "refunded"
    assert not owns(setup)
