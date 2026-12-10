import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..core.config import settings
from ..core.security import hash_password
from ..database.connection import get_db
from ..models.newsletter import NewsletterSubscription
from ..models.password_reset import PasswordResetToken
from ..models.user import User
from ..auth_dependency import get_optional_user
from ..models.contact import ContactMessage
from ..schemas.misc import ContactRequest, ForgotPasswordRequest, NewsletterRequest, ResetPasswordRequest

router = APIRouter(tags=["Account"])


@router.post("/auth/forgot-password")
def forgot_password(data: ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == data.email.lower()).first()
    response = {"message": "If an account exists, reset instructions have been created."}
    if user and user.password:
        raw_token = secrets.token_urlsafe(32)
        db.add(PasswordResetToken(user_id=user.id, token_hash=hashlib.sha256(raw_token.encode()).hexdigest(), expires_at=datetime.now(timezone.utc) + timedelta(minutes=30)))
        db.commit()
        if settings.environment != "production":
            response["demo_token"] = raw_token
    return response


@router.post("/auth/reset-password")
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)):
    token_hash = hashlib.sha256(data.token.encode()).hexdigest()
    record = db.query(PasswordResetToken).filter(PasswordResetToken.token_hash == token_hash, PasswordResetToken.used_at.is_(None)).first()
    expires_at = record.expires_at.replace(tzinfo=timezone.utc) if record and record.expires_at.tzinfo is None else (record.expires_at if record else None)
    if not record or expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")
    user = db.query(User).filter(User.id == record.user_id).first()
    user.password = hash_password(data.password)
    record.used_at = datetime.now(timezone.utc)
    db.commit()
    return {"message": "Password updated successfully"}


@router.post("/newsletter/subscribe")
def subscribe_newsletter(data: NewsletterRequest, db: Session = Depends(get_db)):
    email = data.email.lower()
    subscription = db.query(NewsletterSubscription).filter(NewsletterSubscription.email == email).first()
    if subscription:
        subscription.is_active = True
    else:
        db.add(NewsletterSubscription(email=email))
    db.commit()
    return {"message": "Subscribed successfully"}


@router.post("/contact", status_code=201)
def send_contact_message(data: ContactRequest, db: Session = Depends(get_db), user=Depends(get_optional_user)):
    """Save a message from the Contact page. Works with or without a login."""
    db.add(ContactMessage(
        name=data.name.strip(), email=data.email.lower(), subject=data.subject.strip(),
        message=data.message.strip(), user_id=user["user_id"] if user else None,
    ))
    db.commit()
    return {"message": "Thanks for reaching out. We'll get back to you soon."}
