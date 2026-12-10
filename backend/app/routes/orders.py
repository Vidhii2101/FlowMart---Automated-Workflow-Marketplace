import json

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..auth_dependency import get_current_user, require_admin
from ..database.connection import get_db
from ..models.order import Order, OrderStatus
from ..schemas.order import (
    AdminOrderResponse, CheckoutResponse, OrderResponse, PaymentFailedRequest, VerifyPaymentRequest,
)
from ..services import payment_service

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


@admin_router.get("", response_model=list[AdminOrderResponse])
def all_orders(db: Session = Depends(get_db), current_user=Depends(require_admin)):
    orders = db.query(Order).order_by(Order.id.desc()).all()
    out = []
    for order in orders:
        payment = order.latest_payment
        out.append(AdminOrderResponse(
            id=order.id, workflow_id=order.workflow_id, workflow_name=order.workflow.name,
            amount=order.amount, currency=order.currency, status=order.status,
            paid_at=order.paid_at, created_at=order.created_at,
            user_id=order.user_id, buyer_name=order.user.name, buyer_email=order.user.email,
            razorpay_order_id=order.razorpay_order_id,
            razorpay_payment_id=payment.razorpay_payment_id if payment else None,
            payment_status=payment.status if payment else None,
            payment_method=payment.method if payment else None,
        ))
    return out


@admin_router.get("/stats")
def order_stats(db: Session = Depends(get_db), current_user=Depends(require_admin)):
    counts = dict(db.query(Order.status, func.count(Order.id)).group_by(Order.status).all())
    revenue = db.query(func.coalesce(func.sum(Order.amount), 0)).filter(Order.status == OrderStatus.COMPLETED).scalar()
    return {
        "total_orders": counts.get(OrderStatus.COMPLETED, 0),
        "revenue": revenue,
        "pending_orders": counts.get(OrderStatus.PENDING, 0),
        "failed_orders": counts.get(OrderStatus.FAILED, 0),
        "refunded_orders": counts.get(OrderStatus.REFUNDED, 0),
    }
