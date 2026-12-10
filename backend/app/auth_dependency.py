from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from .auth_utils import decode_access_token


security = HTTPBearer()
optional_security = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    token = credentials.credentials

    payload = decode_access_token(token)

    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )

    if "user_id" not in payload or "role" not in payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token claims")
    return payload


def require_admin(
    current_user=Depends(get_current_user)
):
    if current_user.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )

    return current_user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(optional_security)
):
    """The logged-in user, or None for a visitor. An expired or invalid
    token is treated as a visitor, so public pages still load."""
    if credentials is None:
        return None
    payload = decode_access_token(credentials.credentials)
    if not payload or "user_id" not in payload or "role" not in payload:
        return None
    return payload
