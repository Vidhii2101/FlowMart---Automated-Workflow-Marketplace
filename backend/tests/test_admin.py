"""Admin Buyers/Orders APIs and the public contact form."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import create_access_token
from app.database.connection import Base, get_db
from app.main import app
from app.models import ContactMessage, Order, Payment, User, Wallet, Workflow

client = TestClient(app)


@pytest.fixture
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False)
    app.dependency_overrides[get_db] = lambda: Session()
    session = Session()
    yield session
    session.close()
    app.dependency_overrides.clear()


def auth(user_id, role):
    return {"Authorization": f"Bearer {create_access_token({'user_id': user_id, 'role': role})}"}


@pytest.fixture
def data(db):
    admin = User(name="Admin", email="admin@x.com", role="admin")
    alice = User(name="Alice", email="alice@x.com", role="buyer")
    bob = User(name="Bob", email="bob@x.com", role="buyer", is_active=False)
    wf = Workflow(name="Mailer", description="d", category="c", price=100, status="published")
    db.add_all([admin, alice, bob, wf])
    db.flush()
    db.add(Wallet(user_id=alice.id, balance=25))
    paid = Order(user_id=alice.id, workflow_id=wf.id, amount=100, status="completed", razorpay_order_id="order_a")
    pending = Order(user_id=bob.id, workflow_id=wf.id, amount=100, status="pending")
    db.add_all([paid, pending])
    db.flush()
    db.add(Payment(order_id=paid.id, razorpay_order_id="order_a", razorpay_payment_id="pay_a",
                   amount_paise=10000, status="captured", method="upi"))
    db.commit()
    return {"admin": auth(admin.id, "admin"), "buyer": auth(alice.id, "buyer"), "alice": alice, "paid": paid}


def test_buyers_list_with_totals(data):
    r = client.get("/admin/buyers", headers=data["admin"]).json()
    assert r["total_buyers"] == 2 and r["active_buyers"] == 1 and r["total"] == 2
    alice = next(b for b in r["buyers"] if b["name"] == "Alice")
    assert alice["orders_count"] == 1 and float(alice["total_spent"]) == 100 and alice["credits_balance"] == 25


def test_buyers_search_filter_and_paging(data):
    assert [b["name"] for b in client.get("/admin/buyers?search=bob", headers=data["admin"]).json()["buyers"]] == ["Bob"]
    assert [b["name"] for b in client.get("/admin/buyers?status=disabled", headers=data["admin"]).json()["buyers"]] == ["Bob"]
    page = client.get("/admin/buyers?page_size=1&page=2", headers=data["admin"]).json()
    assert page["total"] == 2 and len(page["buyers"]) == 1


def test_buyer_detail(data):
    r = client.get(f"/admin/buyers/{data['alice'].id}", headers=data["admin"]).json()
    assert r["email"] == "alice@x.com" and r["orders"][0]["razorpay_payment_id"] == "pay_a"
    assert client.get("/admin/buyers/9999", headers=data["admin"]).status_code == 404


def test_orders_list_filters(data):
    all_orders = client.get("/admin/orders", headers=data["admin"]).json()
    assert all_orders["total"] == 2
    assert client.get("/admin/orders?status=pending", headers=data["admin"]).json()["items"][0]["buyer_name"] == "Bob"
    assert client.get("/admin/orders?search=alice", headers=data["admin"]).json()["total"] == 1
    assert client.get(f"/admin/orders?search=%23ORD{data['paid'].id:04d}", headers=data["admin"]).json()["total"] == 1


def test_order_detail_and_stats(data):
    r = client.get(f"/admin/orders/{data['paid'].id}", headers=data["admin"]).json()
    assert r["payments"][0]["status"] == "captured" and r["payment_method"] == "upi"
    stats = client.get("/admin/orders/stats", headers=data["admin"]).json()
    assert stats["total_orders"] == 1 and stats["pending_orders"] == 1 and float(stats["revenue"]) == 100


def test_admin_endpoints_need_admin(data):
    for path in ("/admin/buyers", f"/admin/buyers/{data['alice'].id}", "/admin/orders", f"/admin/orders/{data['paid'].id}"):
        assert client.get(path, headers=data["buyer"]).status_code == 403


def test_contact_form(db):
    ok = {"name": "Visitor", "email": "V@Example.com", "subject": "Hello", "message": "I have a question about pricing."}
    assert client.post("/contact", json=ok).status_code == 201
    assert client.post("/contact", json={**ok, "message": "short"}).status_code == 422
    saved = db.query(ContactMessage).one()
    assert saved.email == "v@example.com" and saved.user_id is None


def test_admin_messages(data, db):
    for i, (name, subject) in enumerate([("Ann", "Billing help"), ("Raj", "Workflow broken")]):
        db.add(ContactMessage(name=name, email=f"{name.lower()}@x.com", subject=subject, message="A long enough message."))
    db.commit()
    r = client.get("/admin/contact-messages", headers=data["admin"]).json()
    assert r["total"] == 2 and r["unread"] == 2 and r["items"][0]["name"] == "Raj"
    assert client.get("/admin/contact-messages?search=billing", headers=data["admin"]).json()["total"] == 1

    msg_id = r["items"][0]["id"]
    assert client.patch(f"/admin/contact-messages/{msg_id}", headers=data["admin"], json={"status": "read"}).json()["status"] == "read"
    assert client.get("/admin/contact-messages?status=new", headers=data["admin"]).json()["unread"] == 1
    assert client.patch(f"/admin/contact-messages/{msg_id}", headers=data["admin"], json={"status": "done"}).status_code == 422
    assert client.patch("/admin/contact-messages/9999", headers=data["admin"], json={"status": "read"}).status_code == 404
    assert client.get("/admin/contact-messages", headers=data["buyer"]).status_code == 403
