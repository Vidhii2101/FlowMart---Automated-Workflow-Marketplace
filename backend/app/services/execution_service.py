"""Starts workflow runs and executes them on an in-process background worker.

Runs are on demand only (no timer). The API inserts a queued execution and
returns its id at once; the worker runs the agent and records the result.
Only valid with a single API process (uvicorn without --workers).
"""

import asyncio
import logging
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..core.config import settings
from ..database.connection import SessionLocal
from ..models import (
    ConnectionStatus,
    UserToolConnection,
    Workflow,
    WorkflowExecution,
    WorkflowInstallation,
)
from . import agent_runner, composio_service, wallet_service
from .automation_service import execution_summary
from .run_events import hub

log = logging.getLogger("flowmart.runs")

_queue: asyncio.Queue | None = None
_worker_task: asyncio.Task | None = None


def _now() -> datetime:
    return datetime.now(timezone.utc)


# ---------------------------------------------------------------- start

def _check_accounts_active(db: Session, inst: WorkflowInstallation) -> None:
    """Pre-run check: every pinned account must still be ACTIVE in Composio."""
    for slug, ids in (inst.connected_accounts or {}).items():
        for ca_id in ids:
            try:
                state = composio_service.account_status(ca_id)
            except composio_service.ComposioError as exc:
                raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc))
            if state != "ACTIVE":
                row = db.query(UserToolConnection).filter(UserToolConnection.connected_account_id == ca_id).first()
                if row:
                    row.status = ConnectionStatus.DISCONNECTED
                inst.status = "needs_connection"
                db.commit()
                raise HTTPException(
                    status.HTTP_409_CONFLICT,
                    {"code": "reconnect_required", "toolkit": slug, "message": f"Reconnect your {slug} account and try again."},
                )


def start_test_run(db: Session, workflow: Workflow, admin_id: int) -> WorkflowExecution:
    if workflow.automation_status not in ("runbook_ready", "tested") or not workflow.runbook:
        raise HTTPException(409, "Finish the setup so the runbook is generated before testing")
    inst = (
        db.query(WorkflowInstallation)
        .filter(WorkflowInstallation.workflow_id == workflow.id, WorkflowInstallation.user_id == admin_id)
        .first()
    )
    if inst is None or inst.status != "ready":
        raise HTTPException(409, {"code": "setup_incomplete", "message": "Connect the required apps and fill the test inputs first."})
    return _start_run(db, workflow, inst, admin_id, "admin_test", charge_credits=False)


def start_buyer_run(db: Session, workflow: Workflow, inst: WorkflowInstallation, user_id: int,
                    is_admin: bool = False) -> WorkflowExecution:
    """Run a purchased workflow with the buyer's own inputs and connected apps.
    Buyers pay run_cost_credits from their wallet; admins run for free."""
    if workflow.status != "published" or not workflow.runbook:
        raise HTTPException(409, {"code": "unavailable", "message": "This workflow is temporarily unavailable. Try again later."})
    if inst.status != "ready":
        raise HTTPException(409, {"code": "setup_incomplete", "message": "Connect the required apps and fill in the inputs first."})
    return _start_run(db, workflow, inst, user_id, "buyer_run", charge_credits=not is_admin)


def _start_run(db: Session, workflow: Workflow, inst: WorkflowInstallation, user_id: int, trigger_type: str,
               charge_credits: bool) -> WorkflowExecution:
    running = db.query(WorkflowExecution).filter(WorkflowExecution.running_lock == inst.id).first()
    if running:
        raise HTTPException(409, {"code": "already_running", "execution_id": running.id, "message": "A run is already in progress."})
    if charge_credits and not wallet_service.summary(db, user_id, limit=0)["can_run"]:
        # Checked early so the buyer hears about credits before any app checks.
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, wallet_service._insufficient(wallet_service.balance(db, user_id)))

    _check_accounts_active(db, inst)

    buyer_keys = {f["key"] for f in (workflow.field_schema or []) if f["scope"] == "buyer"}
    execution = WorkflowExecution(
        id=str(uuid.uuid4()),
        workflow_id=workflow.id,
        installation_id=inst.id,
        user_id=user_id,
        trigger_type=trigger_type,
        status="queued",
        running_lock=inst.id,
        inputs_snapshot={k: v for k, v in (inst.field_values or {}).items() if k in buyer_keys},
        queued_at=_now(),
    )
    db.add(execution)
    if charge_credits:
        # Same transaction as the execution: if the insert fails, the charge is undone.
        wallet_service.charge_run(db, user_id, execution.id, workflow.name)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        running = db.query(WorkflowExecution).filter(WorkflowExecution.running_lock == inst.id).first()
        raise HTTPException(409, {"code": "already_running", "execution_id": running.id if running else None, "message": "A run is already in progress."})
    enqueue(execution.id)
    return execution


# ---------------------------------------------------------------- worker

def enqueue(execution_id: str) -> None:
    if _queue is None:
        log.warning("Run worker is not started; execution %s stays queued", execution_id)
        return
    _queue.put_nowait(execution_id)


async def _worker() -> None:
    semaphore = asyncio.Semaphore(max(1, settings.run_worker_concurrency))

    async def guarded(execution_id: str):
        async with semaphore:
            try:
                await execute(execution_id)
            except Exception:  # never let one run kill the worker
                log.exception("Run %s crashed the executor", execution_id)

    while True:
        execution_id = await _queue.get()
        asyncio.create_task(guarded(execution_id))


def start_worker() -> None:
    """Called from the app lifespan: recover, then start consuming the queue."""
    global _queue, _worker_task
    hub.bind_loop(asyncio.get_running_loop())
    _queue = asyncio.Queue()
    for execution_id in recover():
        _queue.put_nowait(execution_id)
    _worker_task = asyncio.create_task(_worker())


async def stop_worker() -> None:
    if _worker_task:
        _worker_task.cancel()


def recover() -> list[str]:
    """Mark runs interrupted by a restart as failed (never replay them: side
    effects may already have happened) and return queued runs to resume."""
    db = SessionLocal()
    try:
        for ex in db.query(WorkflowExecution).filter(WorkflowExecution.status == "running").all():
            ex.status = "failed"
            ex.success = False
            ex.error = "Interrupted by a server restart. Run it again."
            ex.completed_at = _now()
            ex.running_lock = None
        db.commit()
        return [ex.id for ex in db.query(WorkflowExecution).filter(WorkflowExecution.status == "queued").order_by(WorkflowExecution.queued_at)]
    except Exception:
        log.exception("Run recovery failed (have the migrations been run?)")
        db.rollback()
        return []
    finally:
        db.close()


# ---------------------------------------------------------------- execute

async def execute(execution_id: str) -> None:
    db = SessionLocal()
    try:
        ex = db.get(WorkflowExecution, execution_id)
        if ex is None or ex.status != "queued":
            return
        workflow = db.get(Workflow, ex.workflow_id)
        inst = db.get(WorkflowInstallation, ex.installation_id)
        ex.status = "running"
        ex.started_at = _now()
        db.commit()
        hub.publish(ex.id, {"type": "status", "run": execution_summary(ex, include_diagnostics=False)})
        runbook_at_start = workflow.runbook

        try:
            output = await agent_runner.run_runbook(
                runbook=runbook_at_start,
                run_inputs=ex.inputs_snapshot or {},
                toolkits=inst.connected_toolkits or [],
                accounts=inst.connected_accounts or {},   # the runner's own accounts only
                user_id=ex.user_id,
                model_name=workflow.llm_model or settings.agent_llm_model,
                on_event=lambda event: hub.publish_threadsafe(execution_id, event),
            )
            success, message = agent_runner.classify(output, inst.connected_toolkits or [])
            ex.status = "completed"
            ex.success = success
            ex.message = message
            ex.token_usage = output["usage"]
            ex.tool_call_count = len(output["tool_log"])
            ex.result = {"final_output": output["final_output"][:8000], "tool_log": output["tool_log"]}
            db.refresh(workflow)  # the admin may have changed the setup during the run
            if (
                success
                and ex.trigger_type == "admin_test"
                and workflow.runbook == runbook_at_start
                and workflow.automation_status in ("runbook_ready", "tested")
            ):
                workflow.automation_status = "tested"
                workflow.last_tested_execution_id = ex.id
        except Exception as exc:
            log.exception("Run %s failed", execution_id)
            ex.status = "failed"
            ex.success = False
            ex.error = str(exc)[:2000] or exc.__class__.__name__
        finally:
            ex.completed_at = _now()
            ex.running_lock = None
            inst.last_run_at = ex.completed_at
            # Keep the user-visible steps (labels only) with the run.
            await asyncio.sleep(0)  # let step events queued by the agent thread land first
            ex.result = {**(ex.result or {}), "steps": hub.finish(ex.id)}
            db.commit()
            hub.publish(ex.id, {"type": "status", "run": execution_summary(ex, include_diagnostics=False)})
    finally:
        db.close()
