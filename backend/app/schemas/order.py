from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel


class OrderResponse(BaseModel):
    id: int
    workflow_id: int
    workflow_name: str
    amount: Decimal
    currency: str
    status: str
    paid_at: Optional[datetime] = None
    created_at: datetime


class AdminOrderResponse(OrderResponse):
    user_id: int
    buyer_name: str
    buyer_email: str
    razorpay_order_id: Optional[str] = None
    razorpay_payment_id: Optional[str] = None
    payment_status: Optional[str] = None
    payment_method: Optional[str] = None


class CheckoutPrefill(BaseModel):
    name: str = ""
    email: str = ""


class CheckoutResponse(BaseModel):
    order_id: int
    status: str
    requires_payment: bool
    razorpay_order_id: Optional[str] = None
    amount: Optional[int] = None  # in paise
    currency: Optional[str] = None
    key_id: Optional[str] = None
    workflow_name: Optional[str] = None
    prefill: Optional[CheckoutPrefill] = None


class VerifyPaymentRequest(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


class PaymentFailedRequest(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: Optional[str] = None
    error_code: Optional[str] = None
    error_description: Optional[str] = None
