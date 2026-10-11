from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict


class OrderResponse(BaseModel):
    id: int
    workflow_id: int
    workflow_name: str
    amount: Decimal
    status: str
    created_at: datetime


class AdminOrderResponse(OrderResponse):
    user_id: int
    buyer_name: str
    buyer_email: str
