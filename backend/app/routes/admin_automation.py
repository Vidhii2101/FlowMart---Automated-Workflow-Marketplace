"""Admin setup of a workflow's automation. The workflow is the schedule flow:
create it (with its prompt) -> analyze -> inputs + apps -> runbook -> test run -> publish."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..auth_dependency import require_admin
from ..database.connection import get_db
from ..models import Workflow
from ..schemas.automation import AnalyzeRequest, SetupRequest
from ..services import automation_service, execution_service

router = APIRouter(prefix="/admin/workflows", tags=["Admin Workflow Automation"])


def _workflow(db: Session, workflow_id: int) -> Workflow:
    workflow = db.get(Workflow, workflow_id)
    if workflow is None:
        raise HTTPException(404, "Workflow not found")
    return workflow


@router.get("/{workflow_id}/automation")
def get_automation(workflow_id: int, db: Session = Depends(get_db), admin=Depends(require_admin)):
    return automation_service.automation_state(db, _workflow(db, workflow_id), admin["user_id"])


@router.post("/{workflow_id}/automation/analyze")
def analyze(workflow_id: int, body: AnalyzeRequest, db: Session = Depends(get_db), admin=Depends(require_admin)):
    """Analyze the schedule flow prompt: detect required inputs and apps."""
    workflow = _workflow(db, workflow_id)
    automation_service.analyze(db, workflow, admin["user_id"], body.prompt)
    return automation_service.automation_state(db, workflow, admin["user_id"])


@router.put("/{workflow_id}/automation/setup")
def setup(workflow_id: int, body: SetupRequest, db: Session = Depends(get_db), admin=Depends(require_admin)):
    """Save inputs, scopes, values and app selections; generates the runbook once complete."""
    workflow = _workflow(db, workflow_id)
    automation_service.save_setup(db, workflow, admin["user_id"], body.model_dump(exclude_none=True))
    return automation_service.automation_state(db, workflow, admin["user_id"])


@router.post("/{workflow_id}/automation/test-run", status_code=status.HTTP_202_ACCEPTED)
def test_run(workflow_id: int, db: Session = Depends(get_db), admin=Depends(require_admin)):
    execution = execution_service.start_test_run(db, _workflow(db, workflow_id), admin["user_id"])
    return {"execution_id": execution.id, "status": execution.status}


@router.post("/{workflow_id}/publish")
def publish(workflow_id: int, db: Session = Depends(get_db), admin=Depends(require_admin)):
    workflow = _workflow(db, workflow_id)
    automation_service.publish(db, workflow)
    return automation_service.automation_state(db, workflow, admin["user_id"])


@router.post("/{workflow_id}/unpublish")
def unpublish(workflow_id: int, db: Session = Depends(get_db), admin=Depends(require_admin)):
    workflow = _workflow(db, workflow_id)
    automation_service.unpublish(db, workflow)
    return automation_service.automation_state(db, workflow, admin["user_id"])
