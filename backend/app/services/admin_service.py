"""Read-only data for the admin Buyers and Orders pages."""

from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from ..models import (
    ContactMessage, CreditTopup, CreditTransaction, Order, OrderStatus, User, Wallet, Workflow, WorkflowExecution,
)

ORDER_STATUSES = (OrderStatus.PENDING, OrderStatus.COMPLETED, OrderStatus.FAILED, OrderStatus.REFUNDED)


def _page(page: int, page_size: int) -> tuple[int, int]:
    page = max(1, page)
    page_size = min(100, max(1, page_size))
    return page, page_size


def _like(text: str) -> str:
    return f"%{text.strip()}%"


# --- Buyers -----------------------------------------------------------------

def list_buyers(db: Session, search: str = "", status: str = "", page: int = 1, page_size: int = 20) -> dict:
    page, page_size = _page(page, page_size)

    orders_sq = (
        db.query(Order.user_id.label("user_id"), func.count(Order.id).label("orders_count"),
                 func.coalesce(func.sum(Order.amount), 0).label("total_spent"))
        .filter(Order.status == OrderStatus.COMPLETED)
        .group_by(Order.user_id).subquery()
    )
    runs_sq = (
        db.query(WorkflowExecution.user_id.label("user_id"), func.count(WorkflowExecution.id).label("runs_count"),
                 func.max(WorkflowExecution.queued_at).label("last_run_at"))
        .filter(WorkflowExecution.trigger_type == "buyer_run")
        .group_by(WorkflowExecution.user_id).subquery()
    )

    query = (
        db.query(User, orders_sq.c.orders_count, orders_sq.c.total_spent, runs_sq.c.runs_count,
                 runs_sq.c.last_run_at, Wallet.balance)
        .outerjoin(orders_sq, orders_sq.c.user_id == User.id)
        .outerjoin(runs_sq, runs_sq.c.user_id == User.id)
        .outerjoin(Wallet, Wallet.user_id == User.id)
        .filter(User.role == "buyer")
    )
    if search.strip():
        query = query.filter(or_(User.name.ilike(_like(search)), User.email.ilike(_like(search))))
    if status == "active":
        query = query.filter(User.is_active.is_(True))
    elif status == "disabled":
        query = query.filter(User.is_active.is_(False))

    total = query.count()
    rows = query.order_by(User.id.desc()).offset((page - 1) * page_size).limit(page_size).all()
    buyers = [{
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "auth_provider": user.auth_provider,
        "is_active": user.is_active,
        "created_at": user.created_at,
        "orders_count": orders_count or 0,
        "total_spent": Decimal(total_spent or 0),
        "credits_balance": balance or 0,
        "runs_count": runs_count or 0,
        "last_run_at": last_run_at,
    } for user, orders_count, total_spent, runs_count, last_run_at, balance in rows]

    all_buyers = db.query(User.id).filter(User.role == "buyer")
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_buyers": all_buyers.count(),
        "active_buyers": all_buyers.filter(User.is_active.is_(True)).count(),
        "buyers": buyers,
    }


def buyer_detail(db: Session, user_id: int) -> dict:
    user = db.query(User).filter(User.id == user_id, User.role == "buyer").first()
    if user is None:
        raise HTTPException(404, "Buyer not found")

    orders = db.query(Order).filter(Order.user_id == user_id).order_by(Order.id.desc()).all()
    wallet = db.query(Wallet).filter(Wallet.user_id == user_id).first()
    transactions = (db.query(CreditTransaction).filter(CreditTransaction.user_id == user_id)
                    .order_by(CreditTransaction.id.desc()).limit(20).all())
    topups = db.query(CreditTopup).filter(CreditTopup.user_id == user_id).order_by(CreditTopup.id.desc()).limit(20).all()
    runs = (db.query(WorkflowExecution, Workflow.name)
            .join(Workflow, Workflow.id == WorkflowExecution.workflow_id)
            .filter(WorkflowExecution.user_id == user_id, WorkflowExecution.trigger_type == "buyer_run")
            .order_by(WorkflowExecution.queued_at.desc()).limit(20).all())

    completed = [o for o in orders if o.status == OrderStatus.COMPLETED]
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "auth_provider": user.auth_provider,
        "is_active": user.is_active,
        "created_at": user.created_at,
        "credits_balance": wallet.balance if wallet else 0,
        "orders_count": len(completed),
        "total_spent": sum((o.amount for o in completed), Decimal(0)),
        "credits_purchased": sum(t.credits for t in topups if t.status == "paid"),
        "orders": [_order_row(o) for o in orders],
        "runs": [{
            "id": ex.id, "workflow_name": name, "status": ex.status, "success": ex.success,
            "queued_at": ex.queued_at, "completed_at": ex.completed_at,
        } for ex, name in runs],
        "credit_transactions": [{
            "id": t.id, "amount": t.amount, "balance_after": t.balance_after, "type": t.type,
            "description": t.description, "created_at": t.created_at,
        } for t in transactions],
        "topups": [{
            "id": t.id, "credits": t.credits, "amount": Decimal(t.amount_paise) / 100, "status": t.status,
            "razorpay_payment_id": t.razorpay_payment_id, "created_at": t.created_at, "paid_at": t.paid_at,
        } for t in topups],
    }


# --- Orders -----------------------------------------------------------------

def _order_row(order: Order) -> dict:
    payment = order.latest_payment
    return {
        "id": order.id,
        "workflow_id": order.workflow_id,
        "workflow_name": order.workflow.name if order.workflow else "(deleted workflow)",
        "user_id": order.user_id,
        "buyer_name": order.user.name if order.user else "",
        "buyer_email": order.user.email if order.user else "",
        "amount": order.amount,
        "currency": order.currency,
        "status": order.status,
        "created_at": order.created_at,
        "paid_at": order.paid_at,
        "razorpay_order_id": order.razorpay_order_id,
        "razorpay_payment_id": payment.razorpay_payment_id if payment else None,
        "payment_status": payment.status if payment else None,
        "payment_method": payment.method if payment else None,
    }


def list_orders(db: Session, search: str = "", status: str = "", page: int = 1, page_size: int = 20) -> dict:
    page, page_size = _page(page, page_size)
    query = db.query(Order).join(User, User.id == Order.user_id).outerjoin(Workflow, Workflow.id == Order.workflow_id)
    if status in ORDER_STATUSES:
        query = query.filter(Order.status == status)
    if search.strip():
        like = _like(search)
        filters = [User.name.ilike(like), User.email.ilike(like), Workflow.name.ilike(like),
                   Order.razorpay_order_id.ilike(like)]
        digits = search.strip().lstrip("#").upper().removeprefix("ORD")
        if digits.isdigit():
            filters.append(Order.id == int(digits))
        query = query.filter(or_(*filters))

    total = query.count()
    orders = query.order_by(Order.id.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return {"total": total, "page": page, "page_size": page_size, "items": [_order_row(o) for o in orders]}


def order_detail(db: Session, order_id: int) -> dict:
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "Order not found")
    return {
        **_order_row(order),
        "payments": [{
            "id": p.id, "razorpay_order_id": p.razorpay_order_id, "razorpay_payment_id": p.razorpay_payment_id,
            "amount": Decimal(p.amount_paise) / 100, "currency": p.currency, "status": p.status, "method": p.method,
            "error_code": p.error_code, "error_description": p.error_description,
            "created_at": p.created_at, "updated_at": p.updated_at,
        } for p in order.payments],
    }


def order_stats(db: Session) -> dict:
    counts = dict(db.query(Order.status, func.count(Order.id)).group_by(Order.status).all())
    revenue = (db.query(func.coalesce(func.sum(Order.amount), 0))
               .filter(Order.status == OrderStatus.COMPLETED).scalar())
    topup_revenue = (db.query(func.coalesce(func.sum(CreditTopup.amount_paise), 0))
                     .filter(CreditTopup.status == "paid").scalar())
    return {
        "total_orders": counts.get(OrderStatus.COMPLETED, 0),
        "revenue": revenue,
        "credit_revenue": Decimal(topup_revenue or 0) / 100,
        "pending_orders": counts.get(OrderStatus.PENDING, 0),
        "failed_orders": counts.get(OrderStatus.FAILED, 0),
        "refunded_orders": counts.get(OrderStatus.REFUNDED, 0),
    }


# --- Contact messages ---------------------------------------------------------

MESSAGE_STATUSES = ("new", "read")


def _message_row(m: ContactMessage) -> dict:
    return {
        "id": m.id, "name": m.name, "email": m.email, "subject": m.subject, "message": m.message,
        "user_id": m.user_id, "status": m.status, "created_at": m.created_at,
    }


def list_messages(db: Session, search: str = "", status: str = "", page: int = 1, page_size: int = 20) -> dict:
    page, page_size = _page(page, page_size)
    query = db.query(ContactMessage)
    if status in MESSAGE_STATUSES:
        query = query.filter(ContactMessage.status == status)
    if search.strip():
        like = _like(search)
        query = query.filter(or_(ContactMessage.name.ilike(like), ContactMessage.email.ilike(like),
                                 ContactMessage.subject.ilike(like), ContactMessage.message.ilike(like)))
    total = query.count()
    rows = query.order_by(ContactMessage.id.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return {
        "total": total, "page": page, "page_size": page_size,
        "unread": db.query(ContactMessage.id).filter(ContactMessage.status == "new").count(),
        "items": [_message_row(m) for m in rows],
    }


def set_message_status(db: Session, message_id: int, status: str) -> dict:
    if status not in MESSAGE_STATUSES:
        raise HTTPException(400, "Status must be 'new' or 'read'")
    message = db.get(ContactMessage, message_id)
    if message is None:
        raise HTTPException(404, "Message not found")
    message.status = status
    db.commit()
    return _message_row(message)
