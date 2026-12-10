"""Admin authoring of a workflow's automation (the workflow is the schedule flow).

Lifecycle of workflow.automation_status:
    analyzing -> needs_setup -> runbook_ready -> tested
Any change to the prompt, inputs or apps goes back to needs_setup / runbook_ready,
so a new successful test run is needed before publishing.
"""

import json
import re
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from ..core.config import settings
from ..models import (
    ConnectionStatus,
    UserToolConnection,
    Workflow,
    WorkflowExecution,
    WorkflowInstallation,
)
from . import llm
from .prompts import REQUIREMENT_ANALYZER_PROMPT, RUNBOOK_GENERATOR_PROMPT
from .toolkits import normalize_required_tools

FIELD_TYPES = {"string", "email", "number", "url", "text", "date"}
SCOPES = {"admin", "buyer"}
KEY_RE = re.compile(r"^[a-z][a-z0-9_]{0,49}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
INPUT_REF_RE = re.compile(r"input\.([A-Za-z0-9_]+)")
ACCOUNT_ID_RE = re.compile(r"\bca_[A-Za-z0-9_-]{4,}")


# ---------------------------------------------------------------- helpers

def _conflict_if_published(workflow: Workflow) -> None:
    if workflow.status == "published":
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This workflow is published. Unpublish it before changing its automation.",
        )


def get_admin_installation(db: Session, workflow: Workflow, admin_id: int) -> WorkflowInstallation:
    inst = (
        db.query(WorkflowInstallation)
        .filter(WorkflowInstallation.workflow_id == workflow.id, WorkflowInstallation.user_id == admin_id)
        .first()
    )
    if inst is None:
        inst = WorkflowInstallation(
            user_id=admin_id, workflow_id=workflow.id, is_admin_test=True,
            field_values={}, connected_accounts={}, connected_toolkits=[], tool_connection_status=[],
            status="needs_connection",
        )
        db.add(inst)
        db.flush()
    return inst


def _clean_field(raw: dict) -> dict:
    key = str(raw.get("key") or "").strip().lower()
    key = re.sub(r"[^a-z0-9_]+", "_", key).strip("_")
    ftype = str(raw.get("type") or "string").lower()
    scope = str(raw.get("scope") or "buyer").lower()
    return {
        "key": key,
        "label": str(raw.get("label") or key.replace("_", " ").title())[:100],
        "type": ftype if ftype in FIELD_TYPES else "string",
        "required": bool(raw.get("required", True)),
        "scope": scope if scope in SCOPES else "buyer",
        "description": str(raw.get("description") or "")[:300],
    }


def validate_field_schema(fields) -> list[dict]:
    if not isinstance(fields, list):
        raise HTTPException(422, "field_schema must be a list")
    out, seen = [], set()
    for raw in fields:
        if not isinstance(raw, dict):
            raise HTTPException(422, "Every field must be an object")
        field = _clean_field(raw)
        if not KEY_RE.match(field["key"]):
            raise HTTPException(422, f"Invalid field key: {raw.get('key')!r}")
        if field["key"] in seen:
            raise HTTPException(422, f"Duplicate field key: {field['key']}")
        seen.add(field["key"])
        out.append(field)
    if len(out) > 20:
        raise HTTPException(422, "A workflow can have at most 20 inputs")
    return out


def _check_value(field: dict, value) -> str:
    text = str(value).strip()
    if len(text) > 2000:
        raise HTTPException(422, f"{field['label']} is too long")
    if field["type"] == "email" and not EMAIL_RE.match(text):
        raise HTTPException(422, f"{field['label']} must be an email address")
    if field["type"] == "number":
        try:
            float(text)
        except ValueError:
            raise HTTPException(422, f"{field['label']} must be a number")
    if field["type"] == "url" and not text.startswith(("http://", "https://")):
        raise HTTPException(422, f"{field['label']} must start with http:// or https://")
    return text


def validate_values(schema: list[dict], scope: str, values) -> dict:
    """Keep only values for fields of this scope; validate non-empty ones."""
    values = values if isinstance(values, dict) else {}
    out = {}
    for field in schema:
        if field["scope"] != scope:
            continue
        value = values.get(field["key"])
        if value is None or str(value).strip() == "":
            continue
        out[field["key"]] = _check_value(field, value)
    return out


def missing_fields(schema: list[dict], admin_values: dict, test_values: dict) -> list[dict]:
    missing = []
    for field in schema:
        values = admin_values if field["scope"] == "admin" else test_values
        if field["required"] and not values.get(field["key"]):
            missing.append({"key": field["key"], "label": field["label"], "scope": field["scope"]})
    return missing


# ---------------------------------------------------------------- connections

def resolve_connections(db: Session, user_id: int, required_tools: list[dict], connection_ids) -> tuple[list[dict], dict, list[str]]:
    """Map every required toolkit to one of the user's ACTIVE connections.

    connection_ids are user_tool_connections row ids. Each required toolkit ends as:
    connected (one picked), needs_selection (accounts exist, none picked) or
    connection_required (no account yet). The user always picks explicitly.
    """
    picked = set(_ids(connection_ids))
    items, accounts, toolkits = [], {}, []
    for tool in required_tools or []:
        slug = tool["toolkit"]
        rows = (
            db.query(UserToolConnection)
            .filter(
                UserToolConnection.user_id == user_id,
                UserToolConnection.toolkit_slug == slug,
                UserToolConnection.status == ConnectionStatus.ACTIVE,
            )
            .order_by(UserToolConnection.id)
            .all()
        )
        options = [{"connection_id": r.id, "label": r.account_label or f"{tool['name']} account #{r.id}"} for r in rows]
        chosen = next((r for r in rows if r.id in picked), None)
        item = {**tool, "accounts": options}
        if chosen:
            item.update(state="connected", connection_id=chosen.id)
            accounts[slug] = [chosen.connected_account_id]
            toolkits.append(slug)
        elif rows:
            item.update(state="needs_selection")
        else:
            item.update(state="connection_required")
        items.append(item)
    return items, accounts, toolkits


def _ids(values) -> list[int]:
    return sorted({int(v) for v in (values or []) if str(v).isdigit()})


def _selected_connection_ids(inst: WorkflowInstallation) -> list[int]:
    return [i["connection_id"] for i in (inst.tool_connection_status or []) if i.get("connection_id")]


# ---------------------------------------------------------------- analysis

def analyze(db: Session, workflow: Workflow, admin_id: int, prompt: str | None = None) -> None:
    """Run the requirement analyzer on the workflow prompt and reset the setup."""
    _conflict_if_published(workflow)
    if prompt is not None:
        prompt = prompt.strip()
        if len(prompt) < 10:
            raise HTTPException(422, "The schedule flow prompt must be at least 10 characters")
        workflow.prompt = prompt
    if not workflow.prompt:
        raise HTTPException(422, "This workflow has no schedule flow prompt yet")

    workflow.automation_status = "analyzing"
    db.commit()

    payload = json.dumps({"title": workflow.name, "prompt": workflow.prompt})
    try:
        data = llm.complete_json(REQUIREMENT_ANALYZER_PROMPT, payload, model=settings.runbook_llm_model)
    except llm.LLMError as exc:
        workflow.automation_status = "needs_setup" if workflow.field_schema is not None else None
        db.commit()
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Analysis failed: {exc}. Try again.")

    try:
        schema = validate_field_schema((data.get("fields") or [])[:20])
    except HTTPException:
        schema = []
    detected = data.get("detected_values") if isinstance(data.get("detected_values"), dict) else {}
    admin_values, test_values = {}, {}
    for field in schema:
        value = detected.get(field["key"])
        if value in (None, ""):
            continue
        try:
            checked = _check_value(field, value)
        except HTTPException:
            continue
        (admin_values if field["scope"] == "admin" else test_values)[field["key"]] = checked

    workflow.field_schema = schema
    workflow.admin_field_values = admin_values
    workflow.required_tools = normalize_required_tools(data.get("required_tools"))
    workflow.runbook = None
    workflow.last_tested_execution_id = None
    workflow.llm_model = settings.agent_llm_model
    workflow.automation_status = "needs_setup"

    inst = get_admin_installation(db, workflow, admin_id)
    inst.field_values = test_values
    _refresh_installation(db, workflow, inst, _selected_connection_ids(inst))
    db.commit()


def _refresh_installation(db: Session, workflow: Workflow, inst: WorkflowInstallation, connection_ids) -> None:
    items, accounts, toolkits = resolve_connections(db, inst.user_id, workflow.required_tools or [], connection_ids)
    inst.tool_connection_status = items
    inst.connected_accounts = accounts
    inst.connected_toolkits = toolkits
    buyer_missing = [m for m in missing_fields(workflow.field_schema or [], {}, inst.field_values or {}) if m["scope"] == "buyer"]
    if any(i["state"] != "connected" for i in items):
        inst.status = "needs_connection"
    elif buyer_missing:
        inst.status = "needs_inputs"
    else:
        inst.status = "ready"


# ---------------------------------------------------------------- setup + runbook

def save_setup(db: Session, workflow: Workflow, admin_id: int, data: dict) -> None:
    """Save inputs, scopes, values and app selections. When everything is complete,
    generate the runbook and move to runbook_ready."""
    _conflict_if_published(workflow)
    if workflow.automation_status in (None, "analyzing") or workflow.field_schema is None:
        raise HTTPException(409, "Analyze the schedule flow prompt first")

    schema = validate_field_schema(data.get("field_schema", workflow.field_schema))
    admin_values = validate_values(schema, "admin", data.get("admin_field_values"))
    inst = get_admin_installation(db, workflow, admin_id)
    test_values = validate_values(schema, "buyer", data.get("test_field_values", inst.field_values))
    connection_ids = data.get("connection_ids")
    if connection_ids is None:
        connection_ids = _selected_connection_ids(inst)

    changed = (
        schema != (workflow.field_schema or [])
        or admin_values != (workflow.admin_field_values or {})
        or test_values != (inst.field_values or {})
        or _ids(connection_ids) != _ids(_selected_connection_ids(inst))
    )
    workflow.field_schema = schema
    workflow.admin_field_values = admin_values
    inst.field_values = test_values
    _refresh_installation(db, workflow, inst, connection_ids)

    complete = inst.status == "ready" and not missing_fields(schema, admin_values, test_values)
    if not complete:
        workflow.automation_status = "needs_setup"
        workflow.runbook = None
        workflow.last_tested_execution_id = None
        db.commit()
        return

    if workflow.runbook and not changed and not data.get("regenerate"):
        db.commit()  # nothing changed; keep the runbook and test status
        return

    db.commit()
    runbook = generate_runbook(workflow, inst)
    workflow.runbook = runbook
    workflow.automation_status = "runbook_ready"
    workflow.last_tested_execution_id = None
    db.commit()


def generate_runbook(workflow: Workflow, inst: WorkflowInstallation) -> str:
    schema = workflow.field_schema or []
    buyer_fields = [
        {"key": f["key"], "label": f["label"], "type": f["type"], "required": f["required"], "description": f["description"]}
        for f in schema if f["scope"] == "buyer"
    ]
    payload = {
        "title": workflow.name,
        "user_prompt": workflow.prompt,
        "connected_tools": inst.connected_toolkits or [],
        "admin_fields": workflow.admin_field_values or {},
        "buyer_fields": buyer_fields,
    }
    feedback = ""
    for _attempt in range(2):
        try:
            text = llm.complete_text(
                RUNBOOK_GENERATOR_PROMPT,
                json.dumps(payload) + feedback,
                model=settings.runbook_llm_model,
            )
        except llm.LLMError as exc:
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Runbook generation failed: {exc}. Try again.")
        problems = validate_runbook(text, schema, workflow.admin_field_values or {}, inst.field_values or {})
        if not problems:
            return text
        feedback = "\n\nYour previous runbook was rejected. Fix these problems:\n- " + "\n- ".join(problems)
    raise HTTPException(
        status.HTTP_502_BAD_GATEWAY,
        "The generated runbook failed validation twice: " + "; ".join(problems),
    )


def validate_runbook(text: str, schema: list[dict], admin_values: dict, test_values: dict) -> list[str]:
    problems = []
    buyer_keys = {f["key"] for f in schema if f["scope"] == "buyer"}
    required_buyer = {f["key"] for f in schema if f["scope"] == "buyer" and f["required"]}
    refs = set(INPUT_REF_RE.findall(text))
    if unknown := refs - buyer_keys:
        problems.append("unknown inputs referenced: " + ", ".join(sorted(f"input.{k}" for k in unknown)))
    if missing := required_buyer - refs:
        problems.append("required inputs never referenced: " + ", ".join(sorted(f"input.{k}" for k in missing)))
    admin_texts = {str(v) for v in admin_values.values()}
    for key, value in test_values.items():
        value = str(value)
        if len(value) >= 4 and value not in admin_texts and value.lower() in text.lower():
            problems.append(f"the admin's test value for input.{key} appears in the text; use input.{key} instead")
    if ACCOUNT_ID_RE.search(text):
        problems.append("a connected account ID (ca_...) appears in the text")
    return problems


# ---------------------------------------------------------------- publish

def publish(db: Session, workflow: Workflow) -> None:
    if workflow.automation_status != "tested" or not workflow.last_tested_execution_id:
        raise HTTPException(409, "Run a successful test before publishing")
    workflow.status = "published"
    workflow.published_at = datetime.now(timezone.utc)
    db.commit()


def unpublish(db: Session, workflow: Workflow) -> None:
    workflow.status = "draft"
    db.commit()


# ---------------------------------------------------------------- read model

def execution_summary(ex: WorkflowExecution | None, include_diagnostics: bool = True) -> dict | None:
    if ex is None:
        return None
    data = {
        "id": ex.id,
        "trigger_type": ex.trigger_type,
        "status": ex.status,
        "success": ex.success,
        "message": ex.message,
        "error": ex.error,
        "tool_call_count": ex.tool_call_count,
        "token_usage": ex.token_usage,
        "queued_at": ex.queued_at,
        "started_at": ex.started_at,
        "completed_at": ex.completed_at,
        # Labels and status only, safe for buyers; the tool inputs/outputs stay in diagnostics.
        "steps": (ex.result or {}).get("steps", []),
    }
    if include_diagnostics:
        data["result"] = ex.result
    return data


def automation_state(db: Session, workflow: Workflow, admin_id: int) -> dict:
    inst = (
        db.query(WorkflowInstallation)
        .filter(WorkflowInstallation.workflow_id == workflow.id, WorkflowInstallation.user_id == admin_id)
        .first()
    )
    if inst is not None and workflow.required_tools is not None and workflow.status != "published":
        # Re-resolve so accounts connected since the last save show up.
        _refresh_installation(db, workflow, inst, _selected_connection_ids(inst))
        db.commit()
    last_run = (
        db.query(WorkflowExecution)
        .filter(WorkflowExecution.workflow_id == workflow.id, WorkflowExecution.trigger_type == "admin_test")
        .order_by(WorkflowExecution.queued_at.desc())
        .first()
    )
    schema = workflow.field_schema or []
    test_values = (inst.field_values if inst else {}) or {}
    return {
        "workflow_id": workflow.id,
        "name": workflow.name,
        "status": workflow.status,
        "prompt": workflow.prompt,
        "automation_status": workflow.automation_status,
        "field_schema": schema,
        "admin_field_values": workflow.admin_field_values or {},
        "test_field_values": test_values,
        "required_tools": workflow.required_tools or [],
        "tools": (inst.tool_connection_status if inst else None) or [],
        "installation_status": inst.status if inst else None,
        "missing_fields": missing_fields(schema, workflow.admin_field_values or {}, test_values),
        "runbook": workflow.runbook,
        "llm_model": workflow.llm_model,
        "last_tested_execution_id": workflow.last_tested_execution_id,
        "last_test_run": execution_summary(last_run),
        "can_test": workflow.automation_status in ("runbook_ready", "tested") and bool(workflow.runbook),
        "can_publish": workflow.automation_status == "tested" and workflow.status != "published",
    }
