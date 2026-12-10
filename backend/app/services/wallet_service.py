"""Wallet credits: the welcome bonus, charging buyer runs, and Razorpay top-ups.

Every balance change goes through _apply, which locks the wallet row and writes
a CreditTransaction. (type, reference_id) is unique in the ledger, so a bonus,
top-up or run is never applied twice even when requests race.
"""

import logging

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..core.config import settings
from ..models import CreditTopup, CreditTransaction, CreditTransactionType, TopupStatus, User, Wallet
from . import payment_service

log = logging.getLogger(__name__)


# --- Balance ----------------------------------------------------------------

def _wallet(db: Session, user_id: int, lock: bool = False) -> Wallet:
    query = db.query(Wallet).filter(Wallet.user_id == user_id)
    wallet = (query.with_for_update() if lock else query).first()
    if wallet is None:
        try:
            with db.begin_nested():
                db.add(Wallet(user_id=user_id, balance=0))
        except IntegrityError:
            pass  # created by a concurrent request
        wallet = (query.with_for_update() if lock else query).first()
    return wallet


def balance(db: Session, user_id: int) -> int:
    wallet = db.query(Wallet.balance).filter(Wallet.user_id == user_id).first()
    return wallet[0] if wallet else 0


def _already_applied(db: Session, type_: str, reference_id: str) -> bool:
    return db.query(CreditTransaction.id).filter(
        CreditTransaction.type == type_, CreditTransaction.reference_id == reference_id
    ).first() is not None


def _apply(db: Session, user_id: int, amount: int, type_: str, reference_id: str, description: str) -> Wallet:
    """Add (or with a negative amount, spend) credits. Does not commit."""
    wallet = _wallet(db, user_id, lock=True)
    if wallet.balance + amount < 0:
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, _insufficient(wallet.balance))
    wallet.balance += amount
    db.add(CreditTransaction(user_id=user_id, amount=amount, balance_after=wallet.balance,
                             type=type_, reference_id=reference_id, description=description[:255]))
    db.flush()
    return wallet


def _insufficient(current: int) -> dict:
    return {
        "code": "insufficient_credits",
        "balance": current,
        "required": settings.min_credits_to_run,
        "run_cost": settings.run_cost_credits,
        "message": (f"You need at least {settings.min_credits_to_run} credits to run a workflow "
                    f"(you have {current}). Top up your wallet to continue."),
    }


def grant_signup_bonus(db: Session, user: User) -> None:
    """Give a new buyer the welcome credits. Does not commit; safe to call twice."""
    if user.role != "buyer" or settings.signup_bonus_credits <= 0:
        return
    if _already_applied(db, CreditTransactionType.SIGNUP_BONUS, str(user.id)):
        return
    _apply(db, user.id, settings.signup_bonus_credits, CreditTransactionType.SIGNUP_BONUS,
           str(user.id), "Welcome bonus")


def charge_run(db: Session, user_id: int, execution_id: str, workflow_name: str) -> None:
    """Spend the run cost. The balance must be at least min_credits_to_run first.
    Does not commit: the caller commits it together with the new execution."""
    wallet = _wallet(db, user_id, lock=True)
    if wallet.balance < max(settings.min_credits_to_run, settings.run_cost_credits):
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, _insufficient(wallet.balance))
    _apply(db, user_id, -settings.run_cost_credits, CreditTransactionType.WORKFLOW_RUN,
           execution_id, f"Run: {workflow_name}")


def credit_rules() -> dict:
    return {
        "run_cost": settings.run_cost_credits,
        "min_balance_to_run": settings.min_credits_to_run,
        "credit_price_inr": settings.credit_price_inr,
        "min_topup_credits": settings.min_topup_credits,
        "max_topup_credits": settings.max_topup_credits,
        "signup_bonus": settings.signup_bonus_credits,
    }


def summary(db: Session, user_id: int, limit: int = 25) -> dict:
    transactions = (db.query(CreditTransaction).filter(CreditTransaction.user_id == user_id)
                    .order_by(CreditTransaction.id.desc()).limit(limit).all())
    current = balance(db, user_id)
    return {
        "balance": current,
        "can_run": current >= max(settings.min_credits_to_run, settings.run_cost_credits),
        **credit_rules(),
        "transactions": [{
            "id": t.id, "amount": t.amount, "balance_after": t.balance_after, "type": t.type,
            "description": t.description, "created_at": t.created_at,
        } for t in transactions],
    }


# --- Top-ups ----------------------------------------------------------------

def create_topup(db: Session, user_id: int, credits: int) -> dict:
    if credits < settings.min_topup_credits:
        raise HTTPException(400, f"The minimum top-up is {settings.min_topup_credits} credits")
    if credits > settings.max_topup_credits:
        raise HTTPException(400, f"The maximum top-up is {settings.max_topup_credits} credits")
    payment_service._require_configured()
    user = db.get(User, user_id)
    currency = settings.payment_currency
    amount_paise = payment_service.to_paise(credits * settings.credit_price_inr)
    rzp_order = payment_service.create_razorpay_order(
        amount_paise, currency, receipt=f"topup_u{user_id}_{credits}",
        notes={"kind": "wallet_topup", "user_id": str(user_id), "credits": str(credits)},
    )
    topup = CreditTopup(user_id=user_id, credits=credits, amount_paise=amount_paise, currency=currency,
                        status=TopupStatus.CREATED, razorpay_order_id=rzp_order["id"])
    db.add(topup)
    db.commit()
    return {
        "topup_id": topup.id,
        "credits": credits,
        "razorpay_order_id": rzp_order["id"],
        "amount": amount_paise,
        "currency": currency,
        "key_id": settings.razorpay_key_id,
        "description": f"{credits} FlowMart credits",
        "prefill": {"name": user.name if user else "", "email": user.email if user else ""},
    }


def find_topup(db: Session, razorpay_order_id: str, lock: bool = False) -> CreditTopup | None:
    query = db.query(CreditTopup).filter(CreditTopup.razorpay_order_id == razorpay_order_id)
    return (query.with_for_update() if lock else query).first()


def mark_topup_paid(db: Session, topup: CreditTopup, rzp_payment: dict, signature: str | None = None) -> CreditTopup:
    """Add the purchased credits. Safe to call twice (verify + webhook)."""
    if rzp_payment.get("order_id") != topup.razorpay_order_id:
        raise HTTPException(400, "Payment does not belong to this top-up")
    if int(rzp_payment.get("amount", -1)) != topup.amount_paise or rzp_payment.get("currency") != topup.currency:
        raise HTTPException(400, "Payment amount does not match the top-up")

    state = rzp_payment.get("status")
    if state == "authorized":
        rzp_payment = payment_service.capture_payment(rzp_payment["id"], topup.amount_paise, topup.currency)
        state = rzp_payment.get("status")
    if state != "captured":
        raise HTTPException(400, f"Payment is not complete (status: {state})")

    if topup.status != TopupStatus.PAID:
        topup.status = TopupStatus.PAID
        topup.razorpay_payment_id = rzp_payment["id"]
        topup.method = rzp_payment.get("method")
        topup.error_code = topup.error_description = None
        topup.raw_payload = rzp_payment
        topup.paid_at = payment_service._now()
    if signature:
        topup.razorpay_signature = signature
    if not _already_applied(db, CreditTransactionType.TOPUP, str(topup.id)):
        _apply(db, topup.user_id, topup.credits, CreditTransactionType.TOPUP, str(topup.id),
               f"Top-up: {topup.credits} credits")
    db.commit()
    db.refresh(topup)
    return topup


def verify_topup(db: Session, user_id: int, topup_id: int, razorpay_order_id: str,
                 razorpay_payment_id: str, signature: str) -> CreditTopup:
    payment_service._require_configured()
    if not payment_service.verify_checkout_signature(razorpay_order_id, razorpay_payment_id, signature):
        raise HTTPException(400, "Invalid payment signature")
    topup = find_topup(db, razorpay_order_id, lock=True)
    if topup is None or topup.id != topup_id or topup.user_id != user_id:
        raise HTTPException(404, "Top-up not found")
    if topup.status == TopupStatus.PAID:
        return topup
    return mark_topup_paid(db, topup, payment_service.fetch_payment(razorpay_payment_id), signature)


def record_topup_failure(db: Session, topup: CreditTopup, payment_id: str | None, code: str | None,
                         description: str | None, raw: dict | None = None) -> None:
    if topup.status == TopupStatus.PAID:
        return
    topup.status = TopupStatus.FAILED
    if payment_id and not db.query(CreditTopup.id).filter(CreditTopup.razorpay_payment_id == payment_id,
                                                          CreditTopup.id != topup.id).first():
        topup.razorpay_payment_id = payment_id
    topup.error_code = (code or "")[:100] or None
    topup.error_description = (description or "")[:500] or None
    if raw is not None:
        topup.raw_payload = raw
    db.commit()


def report_topup_failure(db: Session, user_id: int, topup_id: int, razorpay_order_id: str,
                         payment_id: str | None, code: str | None, description: str | None) -> CreditTopup:
    topup = find_topup(db, razorpay_order_id, lock=True)
    if topup is None or topup.id != topup_id or topup.user_id != user_id:
        raise HTTPException(404, "Top-up not found")
    record_topup_failure(db, topup, payment_id, code, description)
    return topup


def topup_summary(topup: CreditTopup) -> dict:
    return {"topup_id": topup.id, "credits": topup.credits, "status": topup.status, "paid_at": topup.paid_at}
