"""Email verification for new accounts and the one-time code step at login.

Secrets are never stored in plain text: verification tokens and login
challenge ids are stored as SHA-256 hashes, and login codes as an HMAC keyed
with SECRET_KEY and bound to their challenge.
"""

import hashlib
import hmac
import logging
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from ..core.config import settings
from ..core.security import hash_password
from ..models import EmailVerificationToken, LoginOtp, PasswordResetToken, User
from . import email_service

log = logging.getLogger("flowmart.auth")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _sha256(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


# --- Email verification -----------------------------------------------------

def send_verification(db: Session, user: User) -> bool:
    """Create a fresh verification link (older unused links stop working) and email it.
    Commits. Returns False if the email could not be sent."""
    now = _now()
    db.query(EmailVerificationToken).filter(
        EmailVerificationToken.user_id == user.id, EmailVerificationToken.used_at.is_(None)
    ).update({EmailVerificationToken.used_at: now}, synchronize_session=False)

    raw = secrets.token_urlsafe(32)
    db.add(EmailVerificationToken(
        user_id=user.id, token_hash=_sha256(raw), created_at=now,
        expires_at=now + timedelta(hours=settings.email_verification_expire_hours),
    ))
    db.commit()

    link = f"{settings.frontend_url.rstrip('/')}/verify-email?{urlencode({'token': raw})}"
    try:
        email_service.send_verification_email(user.email, user.name, link)
        return True
    except email_service.EmailError:
        return False


def verify_email(db: Session, raw_token: str) -> User:
    record = db.query(EmailVerificationToken).filter(EmailVerificationToken.token_hash == _sha256(raw_token)).first()
    if record is None:
        raise HTTPException(400, {"code": "invalid_token", "message": "This verification link is invalid."})
    user = db.get(User, record.user_id)
    if user is None:
        raise HTTPException(400, {"code": "invalid_token", "message": "This verification link is invalid."})
    if user.email_verified:
        return user  # opened the link twice: nothing left to do
    if record.used_at is not None:
        raise HTTPException(400, {"code": "invalid_token",
                                  "message": "This link has been replaced by a newer one. Use the latest email we sent."})
    if _aware(record.expires_at) < _now():
        raise HTTPException(400, {"code": "expired_token", "email": user.email,
                                  "message": "This verification link has expired. Request a new one."})

    now = _now()
    record.used_at = now
    user.email_verified = True
    user.email_verified_at = now
    db.commit()
    return user


def resend_verification(db: Session, email: str) -> dict:
    """Send a new link if the account exists and is unverified. The answer is
    the same either way, so it can't be used to discover accounts."""
    generic = {"message": "If that account needs verifying, we've sent a new link.",
               "resend_in": settings.verification_resend_seconds}
    user = db.query(User).filter(User.email == email.lower()).first()
    if user is None or user.email_verified or not user.is_active:
        return generic
    latest = (db.query(EmailVerificationToken).filter(EmailVerificationToken.user_id == user.id)
              .order_by(EmailVerificationToken.id.desc()).first())
    if latest is not None:
        wait = settings.verification_resend_seconds - (_now() - _aware(latest.created_at)).total_seconds()
        if wait > 0:
            return {**generic, "resend_in": int(wait) + 1}
    send_verification(db, user)
    return generic


# --- Login code (OTP) -------------------------------------------------------

def _otp_hash(challenge_hash: str, otp: str) -> str:
    return hmac.new(settings.secret_key.encode(), f"{challenge_hash}:{otp}".encode(), hashlib.sha256).hexdigest()


def _new_otp() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def _mask(email: str) -> str:
    local, _, domain = email.partition("@")
    shown = local[:2] if len(local) > 2 else local[:1]
    return f"{shown}{'*' * max(1, len(local) - len(shown))}@{domain}"


def _send_otp(user: User, otp: str) -> None:
    try:
        email_service.send_login_otp_email(user.email, user.name, otp)
    except email_service.EmailError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "We couldn't send your login code. Try again in a moment.") from exc


def _challenge_response(challenge_id: str, user: User) -> dict:
    return {
        "otp_required": True,
        "challenge_id": challenge_id,
        "email": _mask(user.email),
        "expires_in": settings.login_otp_expire_minutes * 60,
        "resend_in": settings.login_otp_resend_seconds,
    }


def start_login_challenge(db: Session, user: User) -> dict:
    """After the password is checked: replace any pending code with a new one and email it."""
    challenge_id = secrets.token_urlsafe(32)
    challenge_hash = _sha256(challenge_id)
    otp = _new_otp()
    now = _now()

    row = db.query(LoginOtp).filter(LoginOtp.user_id == user.id).with_for_update().first()
    if row is None:
        row = LoginOtp(user_id=user.id)
        db.add(row)
    row.challenge_hash = challenge_hash
    row.otp_hash = _otp_hash(challenge_hash, otp)
    row.expires_at = now + timedelta(minutes=settings.login_otp_expire_minutes)
    row.last_sent_at = now
    row.attempts = 0
    db.commit()

    _send_otp(user, otp)
    return _challenge_response(challenge_id, user)


def _find_challenge(db: Session, challenge_id: str) -> LoginOtp:
    row = (db.query(LoginOtp).filter(LoginOtp.challenge_hash == _sha256(challenge_id or ""))
           .with_for_update().first())
    if row is None:
        raise HTTPException(400, {"code": "login_expired", "message": "This login session has expired. Log in again."})
    return row


def resend_login_otp(db: Session, challenge_id: str) -> dict:
    """Send a new code for the same login. The new code replaces the old one."""
    row = _find_challenge(db, challenge_id)
    wait = settings.login_otp_resend_seconds - (_now() - _aware(row.last_sent_at)).total_seconds()
    if wait > 0:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS,
                            {"code": "resend_too_soon", "resend_in": int(wait) + 1,
                             "message": f"Wait {int(wait) + 1} seconds before requesting a new code."})
    user = db.get(User, row.user_id)
    otp = _new_otp()
    now = _now()
    row.otp_hash = _otp_hash(row.challenge_hash, otp)
    row.expires_at = now + timedelta(minutes=settings.login_otp_expire_minutes)
    row.last_sent_at = now
    row.attempts = 0
    db.commit()

    _send_otp(user, otp)
    return _challenge_response(challenge_id, user)


def verify_login_otp(db: Session, challenge_id: str, otp: str) -> User:
    row = _find_challenge(db, challenge_id)
    if _aware(row.expires_at) < _now():
        raise HTTPException(400, {"code": "otp_expired", "message": "This code has expired. Request a new one."})
    if row.attempts >= settings.login_otp_max_attempts:
        db.delete(row)
        db.commit()
        raise HTTPException(400, {"code": "login_expired", "message": "Too many wrong codes. Log in again."})

    if not hmac.compare_digest(row.otp_hash, _otp_hash(row.challenge_hash, (otp or "").strip())):
        row.attempts += 1
        left = settings.login_otp_max_attempts - row.attempts
        if left <= 0:
            db.delete(row)
            db.commit()
            raise HTTPException(400, {"code": "login_expired", "message": "Too many wrong codes. Log in again."})
        db.commit()
        raise HTTPException(400, {"code": "invalid_otp", "attempts_left": left,
                                  "message": f"That code is incorrect. {left} {'try' if left == 1 else 'tries'} left."})

    user = db.get(User, row.user_id)
    db.delete(row)  # a code works once
    db.commit()
    if user is None or not user.is_active:
        raise HTTPException(401, "Invalid email or password")
    return user


# --- Password reset -----------------------------------------------------------

RESET_GENERIC = "If an account exists for that email, we've sent a link to reset your password."


def request_password_reset(db: Session, email: str) -> dict:
    """Email a reset link. The answer is the same whether or not the account
    exists, so it can't be used to discover accounts. Sending a new link makes
    older unused links stop working."""
    response = {"message": RESET_GENERIC, "resend_in": settings.password_reset_resend_seconds}
    user = db.query(User).filter(User.email == email.lower()).first()
    if user is None or not user.is_active:
        return response

    latest = (db.query(PasswordResetToken).filter(PasswordResetToken.user_id == user.id)
              .order_by(PasswordResetToken.id.desc()).first())
    if latest is not None:
        wait = settings.password_reset_resend_seconds - (_now() - _aware(latest.created_at)).total_seconds()
        if wait > 0:  # quietly skip: protects the inbox from repeated requests
            return {**response, "resend_in": int(wait) + 1}

    now = _now()
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None)
    ).update({PasswordResetToken.used_at: now}, synchronize_session=False)
    raw = secrets.token_urlsafe(32)
    db.add(PasswordResetToken(
        user_id=user.id, token_hash=_sha256(raw), created_at=now,
        expires_at=now + timedelta(minutes=settings.password_reset_expire_minutes),
    ))
    db.commit()

    link = f"{settings.frontend_url.rstrip('/')}/reset-password?{urlencode({'token': raw})}"
    try:
        email_service.send_password_reset_email(user.email, user.name, link)
    except email_service.EmailError:
        log.error("Password reset email for user %s could not be sent", user.id)
    return response


def _valid_reset_token(db: Session, raw_token: str) -> tuple[PasswordResetToken, User]:
    record = db.query(PasswordResetToken).filter(PasswordResetToken.token_hash == _sha256(raw_token or "")).first()
    user = db.get(User, record.user_id) if record else None
    if record is None or user is None or not user.is_active or record.used_at is not None:
        raise HTTPException(400, {"code": "invalid_token",
                                  "message": "This reset link is invalid or has already been used. Request a new one."})
    if _aware(record.expires_at) < _now():
        raise HTTPException(400, {"code": "expired_token",
                                  "message": "This reset link has expired. Request a new one."})
    return record, user


def check_reset_token(db: Session, raw_token: str) -> dict:
    """Lets the reset page say up front whether the link still works."""
    _, user = _valid_reset_token(db, raw_token)
    return {"valid": True, "email": _mask(user.email)}


def reset_password(db: Session, raw_token: str, new_password: str) -> User:
    record, user = _valid_reset_token(db, raw_token)
    now = _now()
    user.password = hash_password(new_password)
    # Opening a link sent to this inbox proves the address belongs to the user.
    if not user.email_verified:
        user.email_verified = True
        user.email_verified_at = now
    record.used_at = now
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None)
    ).update({PasswordResetToken.used_at: now}, synchronize_session=False)
    # A login code issued with the old password must not work any more.
    db.query(LoginOtp).filter(LoginOtp.user_id == user.id).delete(synchronize_session=False)
    db.commit()
    return user
