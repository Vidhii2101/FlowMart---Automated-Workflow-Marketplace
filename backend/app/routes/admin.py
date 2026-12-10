
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database.connection import get_db
from ..models.user import User
from ..auth_dependency import require_admin
from ..schemas.admin import UserResponse, UserUpdate
from ..services import admin_service

router = APIRouter(
    prefix="/admin",
    tags=["Admin Dashboard"]
)


@router.get("/buyers")
def get_registered_buyers(
    search: str = "",
    status: str = Query("", pattern="^(|active|disabled)$"),
    page: int = 1,
    page_size: int = 20,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin)
):
    """Buyers with their purchases, spend, credit balance and runs."""
    return admin_service.list_buyers(db, search, status, page, page_size)


@router.get("/buyers/{user_id}")
def get_buyer(user_id: int, db: Session = Depends(get_db), current_user=Depends(require_admin)):
    """One buyer's orders, runs, credit history and top-ups."""
    return admin_service.buyer_detail(db, user_id)


@router.get("/contact-messages")
def list_contact_messages(
    search: str = "",
    status: str = Query("", pattern="^(|new|read)$"),
    page: int = 1,
    page_size: int = 20,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin)
):
    """Messages from the Contact page, newest first, with the unread count."""
    return admin_service.list_messages(db, search, status, page, page_size)


class MessageStatusUpdate(BaseModel):
    status: str = Field(pattern="^(new|read)$")


@router.patch("/contact-messages/{message_id}")
def update_contact_message(message_id: int, body: MessageStatusUpdate, db: Session = Depends(get_db), current_user=Depends(require_admin)):
    """Mark a message as read, or back to new."""
    return admin_service.set_message_status(db, message_id, body.status)


@router.get("/users", response_model=list[UserResponse])
def list_users(db: Session = Depends(get_db), current_user=Depends(require_admin)):
    return db.query(User).order_by(User.id.desc()).all()


@router.get("/users/{user_id}", response_model=UserResponse)
def get_user(user_id: int, db: Session = Depends(get_db), current_user=Depends(require_admin)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.patch("/users/{user_id}", response_model=UserResponse)
def update_user(user_id: int, data: UserUpdate, db: Session = Depends(get_db), current_user=Depends(require_admin)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    values = data.model_dump(exclude_unset=True)
    if "email" in values:
        values["email"] = values["email"].lower()
        duplicate = db.query(User).filter(User.email == values["email"], User.id != user_id).first()
        if duplicate:
            raise HTTPException(status_code=409, detail="Email already registered")
    for field, value in values.items():
        setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return user


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(user_id: int, db: Session = Depends(get_db), current_user=Depends(require_admin)):
    if user_id == current_user.get("user_id"):
        raise HTTPException(status_code=400, detail="You cannot delete your own admin account")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    db.delete(user)
    db.commit()
