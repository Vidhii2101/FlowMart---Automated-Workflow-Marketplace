
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..database.connection import get_db
from ..models.user import User
from ..auth_dependency import require_admin
from ..schemas.admin import UserResponse, UserUpdate

router = APIRouter(
    prefix="/admin",
    tags=["Admin Dashboard"]
)


@router.get("/buyers")
def get_registered_buyers(
    db: Session = Depends(get_db),
    current_user=Depends(require_admin)
):
    buyers = (
        db.query(User)
        .filter(User.role == "buyer")
        .order_by(User.id.desc())
        .all()
    )

    return {
        "total_buyers": len(buyers),
        "buyers": [
            {
                "id": buyer.id,
                "name": buyer.name,
                "email": buyer.email,
                "role": buyer.role
            }
            for buyer in buyers
        ]
    }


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
