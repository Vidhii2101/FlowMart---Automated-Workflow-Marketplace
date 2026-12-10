"""Wallet credits: balance, history, and Razorpay top-ups."""

from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..auth_dependency import get_current_user
from ..database.connection import get_db
from ..services import wallet_service

router = APIRouter(prefix="/wallet", tags=["Wallet"])


class TopupRequest(BaseModel):
    credits: int = Field(gt=0)


class TopupVerifyRequest(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


class TopupFailedRequest(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: Optional[str] = None
    error_code: Optional[str] = None
    error_description: Optional[str] = None


@router.get("")
def get_wallet(db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Balance, pricing rules and recent credit transactions."""
    return wallet_service.summary(db, user["user_id"])


@router.post("/topups")
def create_topup(body: TopupRequest, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Start buying credits; returns what the browser needs to open Razorpay Checkout."""
    return wallet_service.create_topup(db, user["user_id"], body.credits)


@router.post("/topups/{topup_id}/verify")
def verify_topup(topup_id: int, body: TopupVerifyRequest, db: Session = Depends(get_db), user=Depends(get_current_user)):
    topup = wallet_service.verify_topup(db, user["user_id"], topup_id, body.razorpay_order_id,
                                        body.razorpay_payment_id, body.razorpay_signature)
    return {**wallet_service.topup_summary(topup), "balance": wallet_service.balance(db, user["user_id"])}


@router.post("/topups/{topup_id}/payment-failed")
def topup_failed(topup_id: int, body: TopupFailedRequest, db: Session = Depends(get_db), user=Depends(get_current_user)):
    topup = wallet_service.report_topup_failure(db, user["user_id"], topup_id, body.razorpay_order_id,
                                                body.razorpay_payment_id, body.error_code, body.error_description)
    return wallet_service.topup_summary(topup)
