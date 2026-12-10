from sqlalchemy.orm import Session

from ..core.config import settings
from ..core.security import hash_password
from ..models.user import User
from ..models.workflow import Workflow
from ..models.order import Order


def seed_admin(db: Session) -> None:
    """Create/update the configured admin without ever logging its password."""
    email = (settings.admin_email or "admin@flowmart.local").lower()
    password = settings.admin_password or "Admin@123456"
    if settings.environment == "production" and (not settings.admin_email or not settings.admin_password):
        return
    admin = db.query(User).filter(User.email == email).first()
    if admin is None:
        db.add(User(name=settings.admin_name, email=email, password=hash_password(password), role="admin", auth_provider="password", email_verified=True))
    else:
        admin.role = "admin"
        admin.name = settings.admin_name
    db.commit()


def seed_demo_data(db: Session) -> None:
    if not settings.seed_demo_data or settings.environment == "production":
        return

    demo_user = db.query(User).filter(User.email == "demo@flowmart.local").first()
    if demo_user is None:
        demo_user = User(name="Demo Buyer", email="demo@flowmart.local", password=hash_password("Demo@123456"), role="buyer", auth_provider="password", email_verified=True)
        db.add(demo_user)
        db.flush()
        from ..services.wallet_service import grant_signup_bonus
        grant_signup_bonus(db, demo_user)

    workflows = [
        ("Gmail Attachment Saver", "Automatically save Gmail attachments to Google Drive.", "Productivity", 10),
        ("Order Notification", "Send notifications whenever a new order arrives.", "Business", 15),
        ("Form to Google Sheets", "Automatically add submitted form data to Google Sheets.", "Automation", 12),
        ("AI Support Ticket Router", "Classify and route support tickets automatically.", "AI Automation", 25),
    ]
    for name, description, category, price in workflows:
        if not db.query(Workflow).filter(Workflow.name == name).first():
            db.add(Workflow(name=name, description=description, category=category, price=price))
    db.commit()
    db.refresh(demo_user)

    first_workflow = db.query(Workflow).order_by(Workflow.id.asc()).first()
    if first_workflow and not db.query(Order).filter(Order.user_id == demo_user.id, Order.workflow_id == first_workflow.id).first():
        db.add(Order(user_id=demo_user.id, workflow_id=first_workflow.id, amount=first_workflow.price, status="completed"))
        db.commit()
