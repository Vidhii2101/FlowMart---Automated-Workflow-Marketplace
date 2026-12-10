"""Live run updates: step labels, the WebSocket, and the worker publishing steps."""

import asyncio
import json

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from starlette.websockets import WebSocketDisconnect

from app.core.security import create_access_token
from app.database.connection import Base, get_db
from app.main import app
from app.models import User, Workflow, WorkflowExecution, WorkflowInstallation
from app.routes import executions as executions_route
from app.services import agent_runner, execution_service, run_events
from app.services.run_events import describe_tool_call, hub

client = TestClient(app)


@pytest.fixture(autouse=True)
def clean_hub():
    hub._steps.clear()
    hub._subscribers.clear()
    yield
    hub._steps.clear()
    hub._subscribers.clear()


@pytest.fixture
def db(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False)
    app.dependency_overrides[get_db] = lambda: Session()
    monkeypatch.setattr(executions_route, "session_factory", Session)
    monkeypatch.setattr(execution_service, "SessionLocal", Session)
    session = Session()
    yield session
    session.close()
    app.dependency_overrides.clear()


@pytest.fixture
def run(db):
    owner = User(name="Owner", email="o@x.com", role="buyer")
    other = User(name="Other", email="x@x.com", role="buyer")
    wf = Workflow(name="Flow", description="d", category="c", price=0, status="published", runbook="do it")
    db.add_all([owner, other, wf])
    db.flush()
    inst = WorkflowInstallation(user_id=owner.id, workflow_id=wf.id, status="ready", connected_accounts={}, connected_toolkits=[])
    db.add(inst)
    db.flush()
    ex = WorkflowExecution(id="run-1", workflow_id=wf.id, installation_id=inst.id, user_id=owner.id,
                           trigger_type="buyer_run", status="running", running_lock=inst.id)
    db.add(ex)
    db.commit()
    token = lambda u: create_access_token({"user_id": u.id, "role": u.role})
    return {"ex": ex, "owner": token(owner), "other": token(other)}


def connect(execution_id, token):
    ws = client.websocket_connect(f"/executions/{execution_id}/ws")
    session = ws.__enter__()
    session.send_text(json.dumps({"type": "auth", "token": token}))
    return ws, session


# --- labels -------------------------------------------------------------------

def test_step_labels_hide_data_and_name_apps():
    args = json.dumps({"tools": [{"tool_slug": "GOOGLEDRIVE_UPLOAD_FILE", "arguments": {"secret": "x"}}]})
    assert describe_tool_call("COMPOSIO_MULTI_EXECUTE_TOOL", args) == ("Google Drive: upload file", ["Google Drive"])
    two = json.dumps({"tools": [{"tool_slug": "GMAIL_FETCH_EMAILS"}, {"tool_slug": "SLACK_SEND_MESSAGE"}]})
    label, apps = describe_tool_call("COMPOSIO_MULTI_EXECUTE_TOOL", two)
    assert label == "Gmail: fetch emails (+1 more)" and apps == ["Gmail", "Slack"]
    assert describe_tool_call("COMPOSIO_SEARCH_TOOLS", "{}")[0] == "Finding the right app actions"
    assert "secret" not in label


def test_failed_tool_output_detected():
    assert run_events.output_failed(json.dumps({"successful": False, "error": "nope"}))
    assert not run_events.output_failed(json.dumps({"successful": True, "data": {}}))


# --- WebSocket ----------------------------------------------------------------

def test_ws_rejects_bad_token(run):
    ws, session = connect("run-1", "not-a-token")
    with pytest.raises(WebSocketDisconnect) as exc:
        session.receive_json()
    assert exc.value.code == executions_route.CLOSE_UNAUTHORIZED
    ws.__exit__(None, None, None)


def test_ws_hides_other_users_runs(run):
    ws, session = connect("run-1", run["other"])
    with pytest.raises(WebSocketDisconnect) as exc:
        session.receive_json()
    assert exc.value.code == executions_route.CLOSE_NOT_FOUND
    ws.__exit__(None, None, None)


def test_ws_streams_steps_and_closes_when_done(run):
    ws, session = connect("run-1", run["owner"])
    snapshot = session.receive_json()
    assert snapshot["type"] == "snapshot" and snapshot["run"]["status"] == "running" and snapshot["run"]["steps"] == []

    started = run_events.step_started("c1", "COMPOSIO_MULTI_EXECUTE_TOOL", json.dumps({"tools": [{"tool_slug": "GMAIL_SEND_EMAIL"}]}))
    session.portal.call(hub.publish, "run-1", started)
    step = session.receive_json()
    assert step["type"] == "step" and step["step"]["label"] == "Gmail: send email" and step["step"]["status"] == "running"

    session.portal.call(hub.publish, "run-1", run_events.step_finished("c1", json.dumps({"successful": True})))
    assert session.receive_json()["step"]["status"] == "done"

    done = {"type": "status", "run": {"id": "run-1", "status": "completed", "success": True}}
    session.portal.call(hub.publish, "run-1", done)
    assert session.receive_json()["run"]["status"] == "completed"
    with pytest.raises(WebSocketDisconnect):
        session.receive_json()
    ws.__exit__(None, None, None)


def test_ws_late_joiner_gets_steps_so_far(run):
    ws, session = connect("run-1", run["owner"])
    session.receive_json()
    session.portal.call(hub.publish, "run-1", run_events.step_started("c9", "COMPOSIO_SEARCH_TOOLS", "{}"))
    session.receive_json()
    ws.__exit__(None, None, None)

    ws2, late = connect("run-1", run["owner"])
    assert [s["id"] for s in late.receive_json()["run"]["steps"]] == ["c9"]
    ws2.__exit__(None, None, None)


def test_ws_finished_run_sends_snapshot_and_closes(run, db):
    db.query(WorkflowExecution).update({"status": "completed", "running_lock": None, "result": {"steps": [{"id": "a", "label": "Done", "status": "done"}]}})
    db.commit()
    ws, session = connect("run-1", run["owner"])
    snap = session.receive_json()
    assert snap["run"]["status"] == "completed" and snap["run"]["steps"][0]["label"] == "Done"
    with pytest.raises(WebSocketDisconnect):
        session.receive_json()
    ws.__exit__(None, None, None)


# --- worker -------------------------------------------------------------------

def test_worker_publishes_status_and_saves_steps(run, db, monkeypatch):
    db.query(WorkflowExecution).update({"status": "queued"})
    db.commit()

    async def fake_run(**kwargs):
        on_event = kwargs["on_event"]
        on_event(run_events.step_started("t1", "COMPOSIO_SEARCH_TOOLS", "{}"))
        on_event(run_events.step_finished("t1", "{}"))
        await asyncio.sleep(0)
        return {"final_output": json.dumps({"task_complete": True, "agent_response": "ok"}), "tool_log": [], "usage": {}}

    monkeypatch.setattr(agent_runner, "run_runbook", fake_run)

    async def scenario():
        hub.bind_loop(asyncio.get_running_loop())
        queue = hub.subscribe("run-1")
        await execution_service.execute("run-1")
        events = []
        while not queue.empty():
            events.append(queue.get_nowait())
        hub.unsubscribe("run-1", queue)
        return events

    events = asyncio.run(scenario())
    kinds = [(e["type"], e.get("run", {}).get("status") or e.get("step", {}).get("status")) for e in events]
    assert kinds == [("status", "running"), ("step", "running"), ("step", "done"), ("status", "completed")]
    db.expire_all()
    saved = db.get(WorkflowExecution, "run-1")
    assert saved.result["steps"][0]["label"] == "Finding the right app actions" and saved.result["steps"][0]["status"] == "done"
    assert hub.steps("run-1") == []
