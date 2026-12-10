from sqlalchemy import JSON, CheckConstraint, Column, ForeignKey, Integer, String, UniqueConstraint, func

from ..database.connection import Base
from ..database.types import UTCDateTime


class Wallet(Base):
    """A user's credit balance. Change it only through wallet_service, which
    writes a CreditTransaction for every change."""

    __tablename__ = "wallets"
    __table_args__ = (CheckConstraint("balance >= 0", name="ck_wallets_balance_non_negative"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True)
    balance = Column(Integer, nullable=False, default=0)
    created_at = Column(UTCDateTime, nullable=False, server_default=func.now())
    updated_at = Column(UTCDateTime, nullable=False, server_default=func.now(), onupdate=func.now())


class CreditTransactionType:
    SIGNUP_BONUS = "signup_bonus"    # reference: user id
    TOPUP = "topup"                  # reference: credit_topups.id
    WORKFLOW_RUN = "workflow_run"    # reference: workflow_executions.id


class CreditTransaction(Base):
    """Ledger of credit changes. (type, reference_id) is unique, so the same
    bonus, top-up or run can never be applied twice."""

    __tablename__ = "credit_transactions"
    __table_args__ = (UniqueConstraint("type", "reference_id", name="uq_credit_transactions_type_reference"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    amount = Column(Integer, nullable=False)          # + added, - spent
    balance_after = Column(Integer, nullable=False)
    type = Column(String(30), nullable=False)
    reference_id = Column(String(64), nullable=True)
    description = Column(String(255), nullable=True)
    created_at = Column(UTCDateTime, nullable=False, server_default=func.now())


class TopupStatus:
    CREATED = "created"   # Razorpay order created, checkout opened
    PAID = "paid"         # credits added
    FAILED = "failed"


class CreditTopup(Base):
    """One Razorpay purchase of wallet credits."""

    __tablename__ = "credit_topups"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    credits = Column(Integer, nullable=False)
    amount_paise = Column(Integer, nullable=False)
    currency = Column(String(3), nullable=False, default="INR")
    status = Column(String(20), nullable=False, default=TopupStatus.CREATED)
    razorpay_order_id = Column(String(64), nullable=False, unique=True)
    razorpay_payment_id = Column(String(64), nullable=True, unique=True)
    razorpay_signature = Column(String(256), nullable=True)
    method = Column(String(30), nullable=True)
    error_code = Column(String(100), nullable=True)
    error_description = Column(String(500), nullable=True)
    raw_payload = Column(JSON, nullable=True)
    paid_at = Column(UTCDateTime, nullable=True)
    created_at = Column(UTCDateTime, nullable=False, server_default=func.now())
    updated_at = Column(UTCDateTime, nullable=False, server_default=func.now(), onupdate=func.now())
