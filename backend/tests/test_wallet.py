"""Wallet credits: signup bonus, run charges, minimum balance, and Razorpay top-ups."""

import hashlib
import hmac
import json

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.security import create_access_token
from app.database.connection import Base, get_db
from app.main import app
from app.models import CreditTransaction, User, Workflow, WorkflowExecution, WorkflowInstallation
from app.services import execution_service, payment_service, wallet_service

KEY_SECRET = "test_key_secret"
WEBHOOK_SECRET = "test_webhook_secret"
client = TestClient(app)


@pytest.fixture
def db(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False)

    def override():
        s = Session()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = override
    monkeypatch.setattr(settings, "razorpay_key_id", "rzp_test_key")
    monkeypatch.setattr(settings, "razorpay_key_secret", KEY_SECRET)
    monkeypatch.setattr(settings, "razorpay_webhook_secret", WEBHOOK_SECRET)
    # Pin the credit rules so a local .env cannot change what is tested.
    for name, value in {"signup_bonus_credits": 10, "run_cost_credits": 5, "min_credits_to_run": 10,
                        "credit_price_inr": 5, "min_topup_credits": 5, "max_topup_credits": 10000}.items():
        monkeypatch.setattr(settings, name, value)
    session = Session()
    yield session
    session.close()
    app.dependency_overrides.clear()


@pytest.fixture
def rzp(monkeypatch):
    state = {"n": 0, "payments": {}}

    def create(amount_paise, currency, receipt, notes):
        state["n"] += 1
        return {"id": f"order_rzp_{state['n']}"}

    monkeypatch.setattr(payment_service, "create_razorpay_order", create)
    monkeypatch.setattr(payment_service, "fetch_payment", lambda pid: state["payments"][pid])
    return state


def register(name="Buyer", email="buyer@example.com"):
    r = client.post("/auth/register", json={"name": name, "email": email, "password": "Password123"})
    assert r.status_code == 201, r.text
    user_id = r.json()["user"]["id"]
    token = create_access_token({"user_id": user_id, "role": "buyer"})
    return user_id, {"Authorization": f"Bearer {token}"}


def ready_install(db, user_id):
    wf = Workflow(name="Flow", description="d", category="c", price=0, status="published", runbook="steps")
    db.add(wf)
    db.flush()
    inst = WorkflowInstallation(user_id=user_id, workflow_id=wf.id, status="ready", connected_accounts={})
    db.add(inst)
    db.commit()
    return wf, inst


def finish(db, execution):
    db.query(WorkflowExecution).filter(WorkflowExecution.id == execution.id).update({"running_lock": None, "status": "completed"})
    db.commit()


def test_register_grants_ten_credits(db):
    _, headers = register()
    wallet = client.get("/wallet", headers=headers).json()
    assert wallet["balance"] == 10 and wallet["can_run"] is True
    assert wallet["transactions"][0]["type"] == "signup_bonus"


def test_signup_bonus_only_once(db):
    user_id, _ = register()
    wallet_service.grant_signup_bonus(db, db.get(User, user_id))
    db.commit()
    assert wallet_service.balance(db, user_id) == 10


def test_run_charges_five_and_needs_ten(db):
    user_id, _ = register()
    wf, inst = ready_install(db, user_id)
    first = execution_service.start_buyer_run(db, wf, inst, user_id)
    assert wallet_service.balance(db, user_id) == 5
    tx = db.query(CreditTransaction).filter(CreditTransaction.type == "workflow_run").one()
    assert tx.amount == -5 and tx.reference_id == first.id
    finish(db, first)
    with pytest.raises(HTTPException) as exc:
        execution_service.start_buyer_run(db, wf, inst, user_id)
    assert exc.value.status_code == 402 and exc.value.detail["code"] == "insufficient_credits"
    assert wallet_service.balance(db, user_id) == 5


def test_admin_runs_are_free(db):
    admin = User(name="Admin", email="admin@example.com", role="admin")
    db.add(admin)
    db.commit()
    wf, inst = ready_install(db, admin.id)
    execution_service.start_buyer_run(db, wf, inst, admin.id, is_admin=True)
    assert wallet_service.balance(db, admin.id) == 0
    assert db.query(CreditTransaction).count() == 0


def test_topup_minimum_and_price(db, rzp):
    _, headers = register()
    assert client.post("/wallet/topups", headers=headers, json={"credits": 4}).status_code == 400
    data = client.post("/wallet/topups", headers=headers, json={"credits": 7}).json()
    assert data["amount"] == 3500 and data["currency"] == "INR" and data["key_id"] == "rzp_test_key"


def _paid(rzp, data, pid):
    rzp["payments"][pid] = {"id": pid, "order_id": data["razorpay_order_id"], "status": "captured",
                            "amount": data["amount"], "currency": "INR", "method": "upi"}
    return rzp["payments"][pid]


def _verify(headers, data, pid):
    sig = hmac.new(KEY_SECRET.encode(), f"{data['razorpay_order_id']}|{pid}".encode(), hashlib.sha256).hexdigest()
    return client.post(f"/wallet/topups/{data['topup_id']}/verify", headers=headers, json={
        "razorpay_order_id": data["razorpay_order_id"], "razorpay_payment_id": pid, "razorpay_signature": sig})


def test_topup_verify_adds_credits_once(db, rzp):
    user_id, headers = register()
    data = client.post("/wallet/topups", headers=headers, json={"credits": 20}).json()
    _paid(rzp, data, "pay_1")
    r = _verify(headers, data, "pay_1")
    assert r.status_code == 200 and r.json()["balance"] == 30 and r.json()["status"] == "paid"
    assert _verify(headers, data, "pay_1").json()["balance"] == 30


def test_topup_bad_signature(db, rzp):
    _, headers = register()
    data = client.post("/wallet/topups", headers=headers, json={"credits": 5}).json()
    _paid(rzp, data, "pay_1")
    r = client.post(f"/wallet/topups/{data['topup_id']}/verify", headers=headers, json={
        "razorpay_order_id": data["razorpay_order_id"], "razorpay_payment_id": "pay_1", "razorpay_signature": "0" * 64})
    assert r.status_code == 400
    assert client.get("/wallet", headers=headers).json()["balance"] == 10


def test_topup_webhook_then_verify(db, rzp):
    _, headers = register()
    data = client.post("/wallet/topups", headers=headers, json={"credits": 5}).json()
    entity = _paid(rzp, data, "pay_w")
    raw = json.dumps({"event": "payment.captured", "payload": {"payment": {"entity": entity}}}).encode()
    sig = hmac.new(WEBHOOK_SECRET.encode(), raw, hashlib.sha256).hexdigest()
    hook = lambda: client.post("/payments/razorpay/webhook", content=raw, headers={
        "X-Razorpay-Signature": sig, "X-Razorpay-Event-Id": "evt_t", "Content-Type": "application/json"})
    assert hook().json() == {"status": "topup_paid"}
    assert hook().json() == {"status": "duplicate"}
    assert _verify(headers, data, "pay_w").json()["balance"] == 15


def test_topup_then_run(db, rzp):
    user_id, headers = register()
    wf, inst = ready_install(db, user_id)
    finish(db, execution_service.start_buyer_run(db, wf, inst, user_id))  # 10 -> 5
    data = client.post("/wallet/topups", headers=headers, json={"credits": 5}).json()
    _paid(rzp, data, "pay_r")
    assert _verify(headers, data, "pay_r").json()["balance"] == 10
    execution_service.start_buyer_run(db, wf, inst, user_id)
    assert wallet_service.balance(db, user_id) == 5
