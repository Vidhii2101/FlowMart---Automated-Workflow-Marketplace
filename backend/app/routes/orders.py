import json

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from ..auth_dependency import get_current_user, require_admin
from ..database.connection import get_db
from ..models.order import Order
from ..schemas.order import (
    CheckoutResponse, OrderResponse, PaymentFailedRequest, VerifyPaymentRequest,
)
from ..services import admin_service, payment_service

router = APIRouter(prefix="/orders", tags=["Orders"])


def serialize_order(order):
    return OrderResponse(
        id=order.id, workflow_id=order.workflow_id, workflow_name=order.workflow.name,
        amount=order.amount, currency=order.currency, status=order.status,
        paid_at=order.paid_at, created_at=order.created_at,
    )


@router.post("/workflows/{workflow_id}/checkout", response_model=CheckoutResponse)
def checkout(workflow_id: int, current_user=Depends(get_current_user), db: Session = Depends(get_db)):
    """Start buying a workflow. Free workflows complete at once; paid ones return
    what the browser needs to open Razorpay Checkout."""
    return payment_service.start_checkout(db, current_user["user_id"], workflow_id)


@router.post("/{order_id}/verify", response_model=OrderResponse)
def verify_payment(order_id: int, body: VerifyPaymentRequest,
                   current_user=Depends(get_current_user), db: Session = Depends(get_db)):
    order = payment_service.verify_checkout(
        db, current_user["user_id"], order_id,
        body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature,
    )
    return serialize_order(order)


@router.post("/{order_id}/payment-failed", response_model=OrderResponse)
def payment_failed(order_id: int, body: PaymentFailedRequest,
                   current_user=Depends(get_current_user), db: Session = Depends(get_db)):
    order = payment_service.report_failure(
        db, current_user["user_id"], order_id, body.razorpay_order_id,
        body.razorpay_payment_id, body.error_code, body.error_description,
    )
    return serialize_order(order)


@router.get("/me", response_model=list[OrderResponse])
def my_orders(current_user=Depends(get_current_user), db: Session = Depends(get_db)):
    orders = db.query(Order).filter(Order.user_id == current_user["user_id"]).order_by(Order.id.desc()).all()
    return [serialize_order(order) for order in orders]


@router.get("/{order_id}", response_model=OrderResponse)
def get_order(order_id: int, current_user=Depends(get_current_user), db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.id == order_id, Order.user_id == current_user["user_id"]).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return serialize_order(order)


webhook_router = APIRouter(prefix="/payments", tags=["Payments"])


@webhook_router.post("/razorpay/webhook")
async def razorpay_webhook(request: Request, db: Session = Depends(get_db)):
    raw = await request.body()
    if not payment_service.verify_webhook_signature(raw, request.headers.get("X-Razorpay-Signature")):
        raise HTTPException(status_code=400, detail="Invalid webhook signature")
    try:
        event = json.loads(raw)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid JSON")
    result = payment_service.handle_webhook(db, request.headers.get("X-Razorpay-Event-Id"), event)
    return {"status": result}


admin_router = APIRouter(prefix="/admin/orders", tags=["Admin Orders"])


@admin_router.get("")
def all_orders(search: str = "", status: str = "", page: int = 1, page_size: int = 20,
               db: Session = Depends(get_db), current_user=Depends(require_admin)):
    """Orders, newest first, with optional status filter and search
    (buyer name or email, workflow name, order number, Razorpay order id)."""
    return admin_service.list_orders(db, search, status, page, page_size)


@admin_router.get("/stats")
def order_stats(db: Session = Depends(get_db), current_user=Depends(require_admin)):
    return admin_service.order_stats(db)


@admin_router.get("/{order_id}")
def order_detail(order_id: int, db: Session = Depends(get_db), current_user=Depends(require_admin)):
    """One order with every Razorpay payment attempt."""
    return admin_service.order_detail(db, order_id)
