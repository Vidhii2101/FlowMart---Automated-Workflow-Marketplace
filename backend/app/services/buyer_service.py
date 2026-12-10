"""A buyer's setup and runs of a workflow they purchased.

Each buyer gets their own installation of the workflow: their input values
(the fields the admin marked scope="buyer") and their own connected app
accounts. Admin values are already baked into the published runbook.
"""

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..models import Order, OrderStatus, User, Workflow, WorkflowExecution, WorkflowInstallation
from . import automation_service, wallet_service
from .automation_service import execution_summary, missing_fields, resolve_connections, validate_values


def get_purchased_workflow(db: Session, user_id: int, workflow_id: int) -> Workflow:
    owned = (
        db.query(Order.id)
        .filter(Order.user_id == user_id, Order.workflow_id == workflow_id, Order.status == OrderStatus.COMPLETED)
        .first()
    )
    workflow = db.get(Workflow, workflow_id) if owned else None
    if workflow is None:
        raise HTTPException(404, "You have not purchased this workflow")
    return workflow


def _find_installation(db: Session, workflow_id: int, user_id: int) -> WorkflowInstallation | None:
    return (
        db.query(WorkflowInstallation)
        .filter(WorkflowInstallation.workflow_id == workflow_id, WorkflowInstallation.user_id == user_id)
        .first()
    )


def get_installation(db: Session, workflow: Workflow, user_id: int) -> WorkflowInstallation:
    inst = _find_installation(db, workflow.id, user_id)
    if inst is None:
        inst = WorkflowInstallation(
            user_id=user_id, workflow_id=workflow.id, is_admin_test=False,
            field_values={}, connected_accounts={}, connected_toolkits=[], tool_connection_status=[],
            status="needs_connection",
        )
        db.add(inst)
        db.flush()
    return inst


def _buyer_fields(workflow: Workflow) -> list[dict]:
    return [f for f in (workflow.field_schema or []) if f["scope"] == "buyer"]


def is_available(workflow: Workflow) -> bool:
    return workflow.status == "published" and bool(workflow.runbook)


def refresh(db: Session, workflow: Workflow, inst: WorkflowInstallation, connection_ids=None) -> None:
    """Re-resolve the buyer's app accounts. When the buyer has exactly one
    account for an app and has not picked one, that account is used."""
    if connection_ids is None:
        connection_ids = automation_service._selected_connection_ids(inst)
    picked = list(automation_service._ids(connection_ids))
    items, _, _ = resolve_connections(db, inst.user_id, workflow.required_tools or [], picked)
    for item in items:
        if item["state"] == "needs_selection" and len(item["accounts"]) == 1:
            picked.append(item["accounts"][0]["connection_id"])
    automation_service._refresh_installation(db, workflow, inst, picked)


def save_setup(db: Session, workflow: Workflow, inst: WorkflowInstallation, data: dict) -> None:
    schema = workflow.field_schema or []
    if "field_values" in data:
        inst.field_values = validate_values(schema, "buyer", data["field_values"])
    refresh(db, workflow, inst, data.get("connection_ids"))
    db.commit()


def _runs(db: Session, inst: WorkflowInstallation | None, limit: int = 10) -> list[WorkflowExecution]:
    if inst is None:
        return []
    return (
        db.query(WorkflowExecution)
        .filter(WorkflowExecution.installation_id == inst.id, WorkflowExecution.user_id == inst.user_id)
        .order_by(WorkflowExecution.queued_at.desc())
        .limit(limit)
        .all()
    )


def _credits(db: Session, user_id: int) -> dict | None:
    """Wallet info for the run page; None for admins, whose runs are free."""
    user = db.get(User, user_id)
    if user is not None and user.role == "admin":
        return None
    return {k: v for k, v in wallet_service.summary(db, user_id, limit=0).items() if k != "transactions"}


def state(db: Session, workflow: Workflow, user_id: int) -> dict:
    inst = get_installation(db, workflow, user_id)
    refresh(db, workflow, inst)  # pick up apps connected since the last visit
    db.commit()

    values = inst.field_values or {}
    runs = _runs(db, inst)
    active = next((r for r in runs if r.status in ("queued", "running")), None)
    available = is_available(workflow)
    return {
        "workflow_id": workflow.id,
        "name": workflow.name,
        "description": workflow.description,
        "category": workflow.category,
        "available": available,
        "fields": _buyer_fields(workflow),
        "field_values": values,
        "tools": inst.tool_connection_status or [],
        "installation_status": inst.status,
        "missing_fields": [m for m in missing_fields(workflow.field_schema or [], {}, values) if m["scope"] == "buyer"],
        "can_run": available and inst.status == "ready" and active is None,
        "credits": _credits(db, user_id),
        "active_run": execution_summary(active, include_diagnostics=False),
        "runs": [execution_summary(r, include_diagnostics=False) for r in runs],
    }


def list_purchased(db: Session, user_id: int) -> list[dict]:
    orders = (
        db.query(Order)
        .filter(Order.user_id == user_id, Order.status == OrderStatus.COMPLETED)
        .order_by(Order.id.desc())
        .all()
    )
    out = []
    for order in orders:
        workflow = order.workflow
        if workflow is None:
            continue
        inst = _find_installation(db, workflow.id, user_id)
        last = _runs(db, inst, limit=1)
        out.append({
            "workflow_id": workflow.id,
            "name": workflow.name,
            "description": workflow.description,
            "category": workflow.category,
            "available": is_available(workflow),
            "required_tools": workflow.required_tools or [],
            "installation_status": inst.status if inst else "not_started",
            "last_run": execution_summary(last[0], include_diagnostics=False) if last else None,
            "purchased_at": order.paid_at or order.created_at,
        })
    return out
