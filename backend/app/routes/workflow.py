from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database.connection import get_db
from ..models.workflow import Workflow
from ..schemas.workflow import (
    WorkflowCreate,
    WorkflowUpdate,
    WorkflowResponse
)
from ..auth_dependency import get_current_user, get_optional_user, require_admin


router = APIRouter(
    prefix="/workflows",
    tags=["Workflows"]
)


# -----------------------------------------
# GET ALL WORKFLOWS
# Public (visitors + buyers see published only), admins see all
# -----------------------------------------
@router.get("/", response_model=list[WorkflowResponse])
def get_workflows(
    db: Session = Depends(get_db),
    current_user=Depends(get_optional_user)
):
    query = db.query(Workflow)
    if not current_user or current_user.get("role") != "admin":
        query = query.filter(Workflow.status == "published")
    workflows = query.order_by(Workflow.id.desc()).all()

    return workflows


# -----------------------------------------
# GET SINGLE WORKFLOW
# Buyer + Admin
# -----------------------------------------
@router.get("/{workflow_id}", response_model=WorkflowResponse)
def get_workflow(
    workflow_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    workflow = (
        db.query(Workflow)
        .filter(Workflow.id == workflow_id)
        .first()
    )

    if not workflow or (current_user.get("role") != "admin" and workflow.status != "published"):
        raise HTTPException(
            status_code=404,
            detail="Workflow not found"
        )

    return workflow


# -----------------------------------------
# CREATE WORKFLOW
# ADMIN ONLY
# The workflow is the schedule flow: it is created as a draft together with
# its prompt. The admin then finishes setup at /admin/workflows/{id}/automation
# (analyze -> inputs + apps -> runbook -> test run -> publish).
# -----------------------------------------
@router.post("/", response_model=WorkflowResponse)
def create_workflow(
    workflow_data: WorkflowCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin)
):
    new_workflow = Workflow(
        name=workflow_data.name,
        description=workflow_data.description,
        category=workflow_data.category,
        price=workflow_data.price,
        prompt=workflow_data.prompt.strip(),
        status="draft",
        created_by=current_user.get("user_id"),
    )

    db.add(new_workflow)
    db.commit()
    db.refresh(new_workflow)

    return new_workflow


# -----------------------------------------
# UPDATE WORKFLOW
# ADMIN ONLY
# -----------------------------------------
@router.put("/{workflow_id}", response_model=WorkflowResponse)
def update_workflow(
    workflow_id: int,
    workflow_data: WorkflowUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin)
):
    workflow = (
        db.query(Workflow)
        .filter(Workflow.id == workflow_id)
        .first()
    )

    if not workflow:
        raise HTTPException(
            status_code=404,
            detail="Workflow not found"
        )

    workflow.name = workflow_data.name
    workflow.description = workflow_data.description
    workflow.category = workflow_data.category
    workflow.price = workflow_data.price

    db.commit()
    db.refresh(workflow)

    return workflow


# -----------------------------------------
# DELETE WORKFLOW
# ADMIN ONLY
# -----------------------------------------
@router.delete("/{workflow_id}")
def delete_workflow(
    workflow_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin)
):
    workflow = (
        db.query(Workflow)
        .filter(Workflow.id == workflow_id)
        .first()
    )

    if not workflow:
        raise HTTPException(
            status_code=404,
            detail="Workflow not found"
        )

    db.delete(workflow)
    db.commit()

    return {
        "message": "Workflow deleted successfully"
    }