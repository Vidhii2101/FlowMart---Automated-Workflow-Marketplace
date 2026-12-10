from sqlalchemy import Column, ForeignKey, Integer, String, func

from ..database.connection import Base
from ..database.types import UTCDateTime


class EmailVerificationToken(Base):
    """A link sent to confirm a new account's email. Only the SHA-256 hash is stored."""

    __tablename__ = "email_verification_tokens"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(64), nullable=False, unique=True)
    expires_at = Column(UTCDateTime, nullable=False)
    used_at = Column(UTCDateTime, nullable=True)
    created_at = Column(UTCDateTime, nullable=False, server_default=func.now())


class LoginOtp(Base):
    """The pending 6-digit login code for a user. One row per user: a new login
    or a resend overwrites otp_hash, so earlier codes stop working."""

    __tablename__ = "login_otps"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True)
    challenge_hash = Column(String(64), nullable=False, unique=True)
    otp_hash = Column(String(64), nullable=False)
    expires_at = Column(UTCDateTime, nullable=False)
    last_sent_at = Column(UTCDateTime, nullable=False)
    attempts = Column(Integer, nullable=False, default=0)
    created_at = Column(UTCDateTime, nullable=False, server_default=func.now())
