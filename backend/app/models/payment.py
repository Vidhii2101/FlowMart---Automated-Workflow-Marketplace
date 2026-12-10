from sqlalchemy import JSON, Column, ForeignKey, Integer, String, func

from sqlalchemy.orm import relationship

from ..database.connection import Base
from ..database.types import UTCDateTime


class PaymentStatus:
    CREATED = "created"        # Razorpay order created, checkout opened
    AUTHORIZED = "authorized"
    CAPTURED = "captured"      # money received
    FAILED = "failed"
    REFUNDED = "refunded"


class Payment(Base):
    """One Razorpay order (a checkout attempt) for an Order, and the payment made against it."""

    __tablename__ = "payments"

    id = Column(Integer, primary_key=True)
    order_id = Column(Integer, ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    razorpay_order_id = Column(String(64), nullable=False, unique=True)
    razorpay_payment_id = Column(String(64), nullable=True, unique=True)
    razorpay_signature = Column(String(256), nullable=True)
    amount_paise = Column(Integer, nullable=False)
    currency = Column(String(3), nullable=False, default="INR")
    status = Column(String(20), nullable=False, default=PaymentStatus.CREATED)
    method = Column(String(30), nullable=True)
    error_code = Column(String(100), nullable=True)
    error_description = Column(String(500), nullable=True)
    raw_payload = Column(JSON, nullable=True)
    created_at = Column(UTCDateTime, nullable=False, server_default=func.now())
    updated_at = Column(UTCDateTime, nullable=False, server_default=func.now(), onupdate=func.now())

    order = relationship("Order", back_populates="payments")


class PaymentWebhookEvent(Base):
    """Razorpay webhook events already received, keyed by X-Razorpay-Event-Id."""

    __tablename__ = "payment_webhook_events"

    id = Column(Integer, primary_key=True)
    event_id = Column(String(64), nullable=False, unique=True)
    event_type = Column(String(64), nullable=False)
    payload = Column(JSON, nullable=True)
    processed_at = Column(UTCDateTime, nullable=True)
    created_at = Column(UTCDateTime, nullable=False, server_default=func.now())
