import asyncio
import json
import logging

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.encoders import jsonable_encoder
from sqlalchemy.orm import Session

from ..auth_dependency import get_current_user
from ..auth_utils import decode_access_token
from ..database.connection import SessionLocal, get_db
from ..models import WorkflowExecution
from ..services.automation_service import execution_summary
from ..services.run_events import hub

router = APIRouter(prefix="/executions", tags=["Executions"])
log = logging.getLogger("flowmart.ws")

AUTH_TIMEOUT_SECONDS = 10
PING_SECONDS = 25
FINISHED = ("completed", "failed")

# Short-lived sessions per lookup: a socket may stay open for minutes and
# must not hold a pooled connection. Replaceable in tests.
session_factory = SessionLocal

# Close codes (4000-4999 are free for applications).
CLOSE_UNAUTHORIZED = 4401
CLOSE_NOT_FOUND = 4404


def _summary_with_live_steps(ex: WorkflowExecution, include_diagnostics: bool) -> dict:
    data = execution_summary(ex, include_diagnostics=include_diagnostics)
    if ex.status not in FINISHED:
        data["steps"] = hub.steps(ex.id)
    return data


@router.get("/{execution_id}")
def get_execution(execution_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """One run. Owners see their run; admins also see the tool log. Clients use
    the WebSocket below for live updates and this as the fallback."""
    ex = db.get(WorkflowExecution, execution_id)
    is_admin = user.get("role") == "admin"
    if ex is None or (ex.user_id != user["user_id"] and not is_admin):
        raise HTTPException(404, "Run not found")
    return _summary_with_live_steps(ex, include_diagnostics=is_admin)


def _load_run(execution_id: str, user: dict) -> dict | None:
    db = session_factory()
    try:
        ex = db.get(WorkflowExecution, execution_id)
        if ex is None or (ex.user_id != user["user_id"] and user.get("role") != "admin"):
            return None
        return _summary_with_live_steps(ex, include_diagnostics=False)
    finally:
        db.close()


async def _authenticate(websocket: WebSocket) -> dict | None:
    """The first message must be {"type": "auth", "token": "<access token>"}.
    Browsers can't set headers on a WebSocket, and a token in the URL would
    end up in server logs."""
    try:
        raw = await asyncio.wait_for(websocket.receive_text(), timeout=AUTH_TIMEOUT_SECONDS)
        message = json.loads(raw)
    except (asyncio.TimeoutError, ValueError, WebSocketDisconnect):
        return None
    if not isinstance(message, dict) or message.get("type") != "auth":
        return None
    payload = decode_access_token(str(message.get("token") or ""))
    if not payload or "user_id" not in payload or "role" not in payload:
        return None
    return payload


@router.websocket("/{execution_id}/ws")
async def watch_execution(websocket: WebSocket, execution_id: str):
    """Live updates for one run.

    Server -> client messages:
      {"type": "snapshot", "run": {...}}   on connect: full current state, including steps so far
      {"type": "status",   "run": {...}}   the run started or finished
      {"type": "step",     "step": {...}}  an agent step started or finished (merge by step.id)
      {"type": "resync"}                   updates were dropped; re-fetch GET /executions/{id}
      {"type": "ping"}                     keep-alive
    The server closes the socket after a finished run's last message.
    """
    await websocket.accept()
    user = await _authenticate(websocket)
    if user is None:
        await websocket.close(code=CLOSE_UNAUTHORIZED, reason="Unauthorized")
        return

    # Subscribe before reading the snapshot so no event can fall in between.
    queue = hub.subscribe(execution_id)
    try:
        run = await asyncio.to_thread(_load_run, execution_id, user)
        if run is None:
            await websocket.close(code=CLOSE_NOT_FOUND, reason="Run not found")
            return
        await websocket.send_json(jsonable_encoder({"type": "snapshot", "run": run}))
        if run["status"] in FINISHED:
            await websocket.close()
            return

        # Watch for the browser closing while we wait for events, so a closed
        # tab is cleaned up at once rather than at the next ping.
        closed = asyncio.create_task(_wait_for_close(websocket))
        try:
            while True:
                next_event = asyncio.create_task(queue.get())
                done, _ = await asyncio.wait({next_event, closed}, timeout=PING_SECONDS,
                                             return_when=asyncio.FIRST_COMPLETED)
                if closed in done:
                    next_event.cancel()
                    return
                if next_event not in done:
                    next_event.cancel()
                    await websocket.send_json({"type": "ping"})
                    continue
                event = next_event.result()
                await websocket.send_json(jsonable_encoder(event))
                if event.get("type") == "status" and event["run"]["status"] in FINISHED:
                    await websocket.close()
                    return
        finally:
            closed.cancel()
    except (WebSocketDisconnect, RuntimeError):
        pass  # the browser went away
    finally:
        hub.unsubscribe(execution_id, queue)


async def _wait_for_close(websocket: WebSocket) -> None:
    """Returns when the client disconnects. Client messages after auth are ignored."""
    try:
        while True:
            message = await websocket.receive()
            if message.get("type") == "websocket.disconnect":
                return
    except (WebSocketDisconnect, RuntimeError):
        return
