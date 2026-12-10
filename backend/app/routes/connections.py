"""The current user's connected app accounts (Composio)."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..auth_dependency import get_current_user
from ..database.connection import get_db
from ..models import ConnectionStatus, UserToolConnection
from ..schemas.automation import ConnectRequest
from ..services import composio_service
from ..services.toolkits import SUPPORTED_TOOLKITS, canonical_toolkit, toolkit_info

router = APIRouter(prefix="/connections", tags=["Connections"])

STATUS_NAMES = {0: "initiated", 1: "active", 2: "disconnected"}
MAX_ACCOUNTS_PER_TOOLKIT = 5


def _out(row: UserToolConnection) -> dict:
    return {
        "id": row.id,
        **toolkit_info(row.toolkit_slug),
        "label": row.account_label,
        "status": STATUS_NAMES.get(row.status, "unknown"),
        "created_at": row.created_at,
    }


def _own(db: Session, user_id: int, connection_id: int) -> UserToolConnection:
    row = db.get(UserToolConnection, connection_id)
    if row is None or row.user_id != user_id:
        raise HTTPException(404, "Connection not found")
    return row


@router.get("")
def list_connections(db: Session = Depends(get_db), user=Depends(get_current_user)):
    rows = (
        db.query(UserToolConnection)
        .filter(UserToolConnection.user_id == user["user_id"], UserToolConnection.status == ConnectionStatus.ACTIVE)
        .order_by(UserToolConnection.toolkit_slug, UserToolConnection.id)
        .all()
    )
    return [_out(r) for r in rows]


@router.post("/connect", status_code=status.HTTP_201_CREATED)
def connect(body: ConnectRequest, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Start OAuth for a toolkit. Open redirect_url in a popup, then call /finalize."""
    slug = canonical_toolkit(body.toolkit)
    if not slug:
        raise HTTPException(422, f"Unsupported app. Supported: {', '.join(SUPPORTED_TOOLKITS)}")
    user_id = user["user_id"]
    rows = db.query(UserToolConnection).filter(UserToolConnection.user_id == user_id, UserToolConnection.toolkit_slug == slug)
    if rows.filter(UserToolConnection.status == ConnectionStatus.ACTIVE).count() >= MAX_ACCOUNTS_PER_TOOLKIT:
        raise HTTPException(409, f"You already have {MAX_ACCOUNTS_PER_TOOLKIT} {slug} accounts connected")

    # Drop unfinished attempts for this app.
    for stale in rows.filter(UserToolConnection.status == ConnectionStatus.INITIATED).all():
        try:
            composio_service.delete_account(stale.connected_account_id)
        except composio_service.ComposioError:
            pass
        db.delete(stale)
    db.commit()

    try:
        ca_id, redirect_url = composio_service.create_connection_link(user_id, slug)
    except composio_service.ComposioError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc))

    count = rows.count() + 1
    row = UserToolConnection(
        user_id=user_id, toolkit_slug=slug, connected_account_id=ca_id,
        account_label=f"{SUPPORTED_TOOLKITS[slug]} account {count}", status=ConnectionStatus.INITIATED,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"connection_id": row.id, "redirect_url": redirect_url, "toolkit": slug}


@router.post("/{connection_id}/finalize")
def finalize(connection_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Check with Composio whether OAuth finished; mark the connection ACTIVE if so."""
    row = _own(db, user["user_id"], connection_id)
    if row.status != ConnectionStatus.ACTIVE:
        try:
            state = composio_service.account_status(row.connected_account_id)
        except composio_service.ComposioError as exc:
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc))
        if state == "ACTIVE":
            row.status = ConnectionStatus.ACTIVE
            db.commit()
            db.refresh(row)
    return _out(row)


@router.delete("/{connection_id}", status_code=status.HTTP_204_NO_CONTENT)
def disconnect(connection_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    row = _own(db, user["user_id"], connection_id)
    try:
        composio_service.delete_account(row.connected_account_id)
    except composio_service.ComposioError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc))
    row.status = ConnectionStatus.DISCONNECTED
    db.commit()
