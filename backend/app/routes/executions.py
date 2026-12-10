from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..auth_dependency import get_current_user
from ..database.connection import get_db
from ..models import WorkflowExecution
from ..services.automation_service import execution_summary

router = APIRouter(prefix="/executions", tags=["Executions"])


@router.get("/{execution_id}")
def get_execution(execution_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Poll one run. Owners see their run; admins also see the tool log."""
    ex = db.get(WorkflowExecution, execution_id)
    is_admin = user.get("role") == "admin"
    if ex is None or (ex.user_id != user["user_id"] and not is_admin):
        raise HTTPException(404, "Run not found")
    return execution_summary(ex, include_diagnostics=is_admin)
