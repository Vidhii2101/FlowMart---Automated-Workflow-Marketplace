from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..auth_dependency import get_current_user
from ..database.connection import get_db
from ..models.user import User
from ..schemas.admin import SelfUserUpdate, UserResponse

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me", response_model=UserResponse)
def get_me(current_user=Depends(get_current_user), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == current_user["user_id"]).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.patch("/me", response_model=UserResponse)
def update_me(data: SelfUserUpdate, current_user=Depends(get_current_user), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == current_user["user_id"]).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=404, detail="User not found")
    values = data.model_dump(exclude_unset=True)
    if "email" in values:
        values["email"] = values["email"].lower()
        if db.query(User).filter(User.email == values["email"], User.id != user.id).first():
            raise HTTPException(status_code=409, detail="Email already registered")
    for field, value in values.items():
        setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return user
