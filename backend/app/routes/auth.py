from fastapi import APIRouter, Depends, HTTPException, status
from google.auth.exceptions import GoogleAuthError
from google.auth.transport.requests import Request
from google.oauth2 import id_token
from sqlalchemy.orm import Session
from ..auth_utils import hash_password, verify_password, create_access_token
from ..database.connection import get_db
from ..models.user import User
from ..schemas.auth import AuthResponse, GoogleLoginRequest, LoginRequest, PublicUser, RegisterRequest
from ..core.config import settings
from ..services import wallet_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=PublicUser, status_code=status.HTTP_201_CREATED)
def register(user_data: RegisterRequest, db: Session = Depends(get_db)):

    # Check whether email already exists
    email = user_data.email.lower()
    existing_user = (
        db.query(User)
        .filter(User.email == email)
        .first()
    )

    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="Email already registered"
        )

    # Create new buyer
    new_user = User(
        name=user_data.name,
        email=email,
        password=hash_password(user_data.password),
        role="buyer"
    )

    db.add(new_user)
    db.flush()
    wallet_service.grant_signup_bonus(db, new_user)
    db.commit()
    db.refresh(new_user)

    return new_user
@router.post("/login", response_model=AuthResponse)
def login(
    user_data: LoginRequest,
    db: Session = Depends(get_db)
):
    user = (
        db.query(User)
        .filter(User.email == user_data.email.lower())
        .first()
    )

    if not user or not user.is_active or not user.password:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    if not verify_password(user_data.password, user.password):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    access_token = create_access_token({
        "user_id": user.id,
        "role": user.role
    })

    return AuthResponse(access_token=access_token, user=user)


@router.post("/google", response_model=AuthResponse)
def google_login(user_data: GoogleLoginRequest, db: Session = Depends(get_db)):
    if not settings.google_client_id:
        raise HTTPException(status_code=503, detail="Google sign-in is not configured")
    try:
        claims = id_token.verify_oauth2_token(user_data.credential, Request(), settings.google_client_id)
    except (ValueError, GoogleAuthError) as exc:
        raise HTTPException(status_code=401, detail="Invalid Google credential") from exc

    email = claims.get("email", "").lower()
    google_sub = claims.get("sub")
    if not email or not google_sub or not claims.get("email_verified", False):
        raise HTTPException(status_code=401, detail="Google account email is not verified")

    user = db.query(User).filter(User.google_sub == google_sub).first() or db.query(User).filter(User.email == email).first()
    if user is None:
        user = User(name=claims.get("name") or email.split("@")[0], email=email, google_sub=google_sub, auth_provider="google", role="buyer")
        db.add(user)
        db.flush()
        wallet_service.grant_signup_bonus(db, user)
    else:
        if not user.is_active:
            raise HTTPException(status_code=403, detail="User account is disabled")
        user.google_sub = google_sub
        user.auth_provider = "google"
    db.commit()
    db.refresh(user)
    return AuthResponse(access_token=create_access_token({"user_id": user.id, "role": user.role}), user=user)

from ..auth_dependency import get_current_user, require_admin

@router.get("/protected")
def protected_route(current_user=Depends(get_current_user)):
    return {
        "message": "You are authenticated",
        "user": current_user
    }


@router.get("/admin-test")
def admin_test(current_user=Depends(require_admin)):
    return {
        "message": "Admin access granted",
        "user": current_user
    }
