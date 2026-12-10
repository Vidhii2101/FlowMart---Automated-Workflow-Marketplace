"""Razorpay payments for workflow purchases.

Flow: checkout creates (or reuses) a pending Order and a Razorpay order; the
browser opens Razorpay Checkout; on success the frontend calls verify, and
Razorpay also sends a webhook. Both paths end in mark_paid, which is idempotent,
so whichever arrives first completes the order.
"""

import hashlib
import hmac
import logging
from datetime import datetime, timezone
from decimal import ROUND_HALF_UP, Decimal

import httpx
from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..core.config import settings
from ..models import Order, OrderStatus, Payment, PaymentStatus, PaymentWebhookEvent, User, Workflow

log = logging.getLogger(__name__)

API_BASE = "https://api.razorpay.com/v1"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def is_configured() -> bool:
    return bool(settings.razorpay_key_id and settings.razorpay_key_secret)


def _require_configured() -> None:
    if not is_configured():
        raise HTTPException(503, "Payments are not configured")


def to_paise(amount) -> int:
    return int((Decimal(str(amount)) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


# --- Razorpay API -----------------------------------------------------------

def _api(method: str, path: str, json: dict | None = None) -> dict:
    try:
        response = httpx.request(
            method, f"{API_BASE}{path}", json=json, timeout=20,
            auth=(settings.razorpay_key_id, settings.razorpay_key_secret),
        )
    except httpx.HTTPError as exc:
        log.warning("Razorpay request failed: %s", exc)
        raise HTTPException(502, "Could not reach the payment provider") from exc
    if response.status_code >= 400:
        log.warning("Razorpay %s %s -> %s %s", method, path, response.status_code, response.text[:500])
        raise HTTPException(502, "The payment provider rejected the request")
    return response.json()


def create_razorpay_order(amount_paise: int, currency: str, receipt: str, notes: dict) -> dict:
    return _api("POST", "/orders", {"amount": amount_paise, "currency": currency, "receipt": receipt, "notes": notes})


def fetch_payment(payment_id: str) -> dict:
    return _api("GET", f"/payments/{payment_id}")


def capture_payment(payment_id: str, amount_paise: int, currency: str) -> dict:
    return _api("POST", f"/payments/{payment_id}/capture", {"amount": amount_paise, "currency": currency})


# --- Signatures -------------------------------------------------------------

def _hmac_hex(secret: str, message: str | bytes) -> str:
    if isinstance(message, str):
        message = message.encode()
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


def verify_checkout_signature(razorpay_order_id: str, razorpay_payment_id: str, signature: str) -> bool:
    expected = _hmac_hex(settings.razorpay_key_secret or "", f"{razorpay_order_id}|{razorpay_payment_id}")
    return hmac.compare_digest(expected, signature or "")


def verify_webhook_signature(raw_body: bytes, signature: str | None) -> bool:
    if not settings.razorpay_webhook_secret or not signature:
        return False
    return hmac.compare_digest(_hmac_hex(settings.razorpay_webhook_secret, raw_body), signature)


# --- Checkout ---------------------------------------------------------------

def start_checkout(db: Session, user_id: int, workflow_id: int) -> dict:
    workflow = db.get(Workflow, workflow_id)
    if workflow is None or workflow.status != "published":
        raise HTTPException(404, "Workflow not found")
    user = db.get(User, user_id)

    order = db.query(Order).filter(Order.user_id == user_id, Order.workflow_id == workflow_id).first()
    if order and order.status == OrderStatus.COMPLETED:
        raise HTTPException(409, "You already own this workflow")

    currency = settings.payment_currency
    amount_paise = to_paise(workflow.price or 0)
    if order is None:
        order = Order(user_id=user_id, workflow_id=workflow_id, amount=workflow.price or 0,
                      currency=currency, status=OrderStatus.PENDING)
        db.add(order)
        db.flush()
    else:  # retry after a failed or abandoned attempt; charge today's price
        order.amount = workflow.price or 0
        order.currency = currency
        order.status = OrderStatus.PENDING

    if amount_paise == 0:  # free workflow: no payment needed
        order.status = OrderStatus.COMPLETED
        order.paid_at = _now()
        db.commit()
        return {"order_id": order.id, "status": order.status, "requires_payment": False}

    _require_configured()
    rzp_order = create_razorpay_order(
        amount_paise, currency, receipt=f"order_{order.id}",
        notes={"order_id": str(order.id), "user_id": str(user_id), "workflow_id": str(workflow_id)},
    )
    order.razorpay_order_id = rzp_order["id"]
    db.add(Payment(order_id=order.id, razorpay_order_id=rzp_order["id"], amount_paise=amount_paise,
                   currency=currency, status=PaymentStatus.CREATED))
    db.commit()
    return {
        "order_id": order.id,
        "status": order.status,
        "requires_payment": True,
        "razorpay_order_id": rzp_order["id"],
        "amount": amount_paise,
        "currency": currency,
        "key_id": settings.razorpay_key_id,
        "workflow_name": workflow.name,
        "prefill": {"name": user.name if user else "", "email": user.email if user else ""},
    }


def _locked_payment(db: Session, razorpay_order_id: str) -> Payment | None:
    payment = (db.query(Payment).filter(Payment.razorpay_order_id == razorpay_order_id)
               .with_for_update().first())
    if payment is not None:
        db.query(Order).filter(Order.id == payment.order_id).with_for_update().first()
    return payment


def mark_paid(db: Session, payment: Payment, rzp_payment: dict, signature: str | None = None) -> Order:
    """Record a successful Razorpay payment and complete its order. Safe to call twice."""
    order = payment.order
    if rzp_payment.get("order_id") != payment.razorpay_order_id:
        raise HTTPException(400, "Payment does not belong to this order")
    if int(rzp_payment.get("amount", -1)) != payment.amount_paise or rzp_payment.get("currency") != payment.currency:
        raise HTTPException(400, "Payment amount does not match the order")

    status = rzp_payment.get("status")
    if status == PaymentStatus.AUTHORIZED:  # auto-capture is off on this account
        rzp_payment = capture_payment(rzp_payment["id"], payment.amount_paise, payment.currency)
        status = rzp_payment.get("status")
    if status != PaymentStatus.CAPTURED:
        raise HTTPException(400, f"Payment is not complete (status: {status})")

    if payment.status != PaymentStatus.CAPTURED:
        payment.status = PaymentStatus.CAPTURED
        payment.razorpay_payment_id = rzp_payment["id"]
        payment.method = rzp_payment.get("method")
        payment.error_code = payment.error_description = None
        payment.raw_payload = rzp_payment
    if signature:
        payment.razorpay_signature = signature
    if order.status != OrderStatus.COMPLETED:
        order.status = OrderStatus.COMPLETED
        order.amount = Decimal(payment.amount_paise) / 100
        order.paid_at = _now()
    db.commit()
    db.refresh(order)
    return order


def verify_checkout(db: Session, user_id: int, order_id: int, razorpay_order_id: str,
                    razorpay_payment_id: str, signature: str) -> Order:
    _require_configured()
    if not verify_checkout_signature(razorpay_order_id, razorpay_payment_id, signature):
        raise HTTPException(400, "Invalid payment signature")
    payment = _locked_payment(db, razorpay_order_id)
    if payment is None or payment.order_id != order_id or payment.order.user_id != user_id:
        raise HTTPException(404, "Order not found")
    if payment.status == PaymentStatus.CAPTURED:
        return payment.order
    return mark_paid(db, payment, fetch_payment(razorpay_payment_id), signature)


def record_failure(db: Session, payment: Payment, payment_id: str | None, code: str | None,
                   description: str | None, raw: dict | None = None) -> None:
    if payment.status == PaymentStatus.CAPTURED:
        return  # a later retry in the same checkout already succeeded
    payment.status = PaymentStatus.FAILED
    if payment_id and not db.query(Payment.id).filter(Payment.razorpay_payment_id == payment_id,
                                                      Payment.id != payment.id).first():
        payment.razorpay_payment_id = payment_id
    payment.error_code = (code or "")[:100] or None
    payment.error_description = (description or "")[:500] or None
    if raw is not None:
        payment.raw_payload = raw
    if payment.order.status == OrderStatus.PENDING:
        payment.order.status = OrderStatus.FAILED
    db.commit()


def report_failure(db: Session, user_id: int, order_id: int, razorpay_order_id: str,
                   payment_id: str | None, code: str | None, description: str | None) -> Order:
    payment = _locked_payment(db, razorpay_order_id)
    if payment is None or payment.order_id != order_id or payment.order.user_id != user_id:
        raise HTTPException(404, "Order not found")
    record_failure(db, payment, payment_id, code, description)
    return payment.order


# --- Webhooks ---------------------------------------------------------------

def _handle_topup_event(db: Session, event_type: str, rzp_payment: dict) -> str:
    """Payment events for a wallet top-up rather than a workflow order."""
    from . import wallet_service  # imported here: wallet_service imports this module

    topup = wallet_service.find_topup(db, rzp_payment.get("order_id", ""), lock=True)
    if topup is None:
        return "unknown_order"
    if event_type == "payment.failed":
        wallet_service.record_topup_failure(db, topup, rzp_payment.get("id"), rzp_payment.get("error_code"),
                                            rzp_payment.get("error_description"), rzp_payment)
        return "topup_failed_recorded"
    try:
        wallet_service.mark_topup_paid(db, topup, rzp_payment)
        return "topup_paid"
    except HTTPException as exc:
        if exc.status_code >= 500:
            db.rollback()
            raise
        log.warning("Webhook %s for top-up %s not applied: %s", event_type, topup.razorpay_order_id, exc.detail)
        db.rollback()
        return "rejected"


def handle_webhook(db: Session, event_id: str | None, event: dict) -> str:
    event_type = event.get("event", "")
    if event_id:
        db.add(PaymentWebhookEvent(event_id=event_id, event_type=event_type, payload=event))
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            return "duplicate"

    payload = event.get("payload", {})
    rzp_payment = payload.get("payment", {}).get("entity") or {}

    if event_type in ("payment.captured", "order.paid", "payment.failed"):
        payment = _locked_payment(db, rzp_payment.get("order_id", ""))
        if payment is None:
            result = _handle_topup_event(db, event_type, rzp_payment)
        elif event_type == "payment.failed":
            record_failure(db, payment, rzp_payment.get("id"), rzp_payment.get("error_code"),
                           rzp_payment.get("error_description"), rzp_payment)
            result = "failed_recorded"
        else:
            try:
                mark_paid(db, payment, rzp_payment)
                result = "paid"
            except HTTPException as exc:
                if exc.status_code >= 500:  # provider unreachable: fail so Razorpay retries
                    db.rollback()
                    raise
                log.warning("Webhook %s for %s not applied: %s", event_type, payment.razorpay_order_id, exc.detail)
                db.rollback()
                result = "rejected"
    elif event_type == "refund.processed":
        refund = payload.get("refund", {}).get("entity") or {}
        payment = (db.query(Payment).filter(Payment.razorpay_payment_id == refund.get("payment_id"))
                   .with_for_update().first())
        if payment is None:
            result = "unknown_payment"
        else:
            refunded = rzp_payment.get("amount_refunded", refund.get("amount", 0))
            if int(refunded or 0) >= payment.amount_paise:  # full refund revokes access
                payment.status = PaymentStatus.REFUNDED
                payment.order.status = OrderStatus.REFUNDED
            result = "refund_recorded"
    else:
        result = "ignored"

    if event_id:
        row = db.query(PaymentWebhookEvent).filter(PaymentWebhookEvent.event_id == event_id).first()
        if row is None:  # rolled back above; record it again
            row = PaymentWebhookEvent(event_id=event_id, event_type=event_type, payload=event)
            db.add(row)
        row.processed_at = _now()
    db.commit()
    return result
