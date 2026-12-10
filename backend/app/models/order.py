from sqlalchemy import Column, ForeignKey, Integer, Numeric, String, UniqueConstraint, func

from sqlalchemy.orm import relationship

from ..database.connection import Base
from ..database.types import UTCDateTime


class OrderStatus:
    PENDING = "pending"        # checkout started, not paid yet
    COMPLETED = "completed"    # paid (or free): the buyer owns the workflow
    FAILED = "failed"          # last payment attempt failed; can be retried
    REFUNDED = "refunded"      # fully refunded: access revoked


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (UniqueConstraint("user_id", "workflow_id", name="uq_order_user_workflow"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    workflow_id = Column(Integer, ForeignKey("workflows.id", ondelete="CASCADE"), nullable=False, index=True)
    amount = Column(Numeric(10, 2), nullable=False)
    currency = Column(String(3), nullable=False, default="INR")
    status = Column(String(20), nullable=False, default=OrderStatus.PENDING)
    razorpay_order_id = Column(String(64), nullable=True, unique=True)  # latest checkout attempt
    paid_at = Column(UTCDateTime, nullable=True)
    created_at = Column(UTCDateTime, server_default=func.now(), nullable=False)
    updated_at = Column(UTCDateTime, nullable=False, server_default=func.now(), onupdate=func.now())

    user = relationship("User")
    workflow = relationship("Workflow")
    payments = relationship("Payment", back_populates="order", order_by="Payment.id.desc()", cascade="all, delete-orphan")

    @property
    def latest_payment(self):
        return self.payments[0] if self.payments else None
