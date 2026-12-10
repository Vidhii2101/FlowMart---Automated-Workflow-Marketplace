from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database.connection import get_db
from ..models.newsletter import NewsletterSubscription
from ..models.user import User
from ..auth_dependency import get_optional_user
from ..models.contact import ContactMessage
from ..schemas.misc import ContactRequest, ForgotPasswordRequest, NewsletterRequest, ResetPasswordRequest, ResetTokenCheckRequest
from ..services import auth_service

router = APIRouter(tags=["Account"])


@router.post("/auth/forgot-password")
def forgot_password(data: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """Email a password reset link. Same answer whether or not the account exists."""
    return auth_service.request_password_reset(db, data.email)


@router.post("/auth/reset-password/check")
def check_reset_link(data: ResetTokenCheckRequest, db: Session = Depends(get_db)):
    """Used by the reset page to show an expired or used link before the form."""
    return auth_service.check_reset_token(db, data.token)


@router.post("/auth/reset-password")
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)):
    auth_service.reset_password(db, data.token, data.password)
    return {"message": "Your password has been changed. Log in with your new password."}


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
