"""Buyer side: set up and run the workflows the current user purchased."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from ..auth_dependency import get_current_user
from ..database.connection import get_db
from ..schemas.automation import BuyerSetupRequest
from ..services import buyer_service, execution_service

router = APIRouter(prefix="/my/workflows", tags=["My Workflows"])


@router.get("")
def my_workflows(db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Purchased workflows with setup status and the latest run."""
    return buyer_service.list_purchased(db, user["user_id"])


@router.get("/{workflow_id}")
def get_setup(workflow_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Inputs to fill, apps to connect, and recent runs."""
    workflow = buyer_service.get_purchased_workflow(db, user["user_id"], workflow_id)
    return buyer_service.state(db, workflow, user["user_id"])


@router.put("/{workflow_id}/setup")
def save_setup(workflow_id: int, body: BuyerSetupRequest, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Save the buyer's input values and the app accounts to use."""
    workflow = buyer_service.get_purchased_workflow(db, user["user_id"], workflow_id)
    inst = buyer_service.get_installation(db, workflow, user["user_id"])
    buyer_service.save_setup(db, workflow, inst, body.model_dump(exclude_none=True))
    return buyer_service.state(db, workflow, user["user_id"])


@router.post("/{workflow_id}/run", status_code=status.HTTP_202_ACCEPTED)
def run(workflow_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Start a run now. Poll GET /executions/{execution_id} for the result."""
    workflow = buyer_service.get_purchased_workflow(db, user["user_id"], workflow_id)
    inst = buyer_service.get_installation(db, workflow, user["user_id"])
    buyer_service.refresh(db, workflow, inst)
    db.commit()
    execution = execution_service.start_buyer_run(db, workflow, inst, user["user_id"], is_admin=user.get("role") == "admin")
    return {"execution_id": execution.id, "status": execution.status}
