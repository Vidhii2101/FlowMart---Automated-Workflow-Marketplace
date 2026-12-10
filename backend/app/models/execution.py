from sqlalchemy import JSON, Boolean, Column, ForeignKey, Integer, String, Text, func

from ..database.connection import Base
from ..database.types import UTCDateTime


class WorkflowExecution(Base):
    """One run of a workflow. Never overwritten by a later run."""

    __tablename__ = "workflow_executions"

    id = Column(String(36), primary_key=True)
    workflow_id = Column(Integer, ForeignKey("workflows.id", ondelete="CASCADE"), nullable=False)
    installation_id = Column(Integer, ForeignKey("workflow_installations.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    trigger_type = Column(String(20), nullable=False)       # admin_test | buyer_run
    status = Column(String(20), nullable=False, default="queued")  # queued | running | completed | failed
    success = Column(Boolean, nullable=True)
    inputs_snapshot = Column(JSON, nullable=True)
    result = Column(JSON, nullable=True)
    message = Column(Text, nullable=True)
    error = Column(Text, nullable=True)
    token_usage = Column(JSON, nullable=True)
    tool_call_count = Column(Integer, nullable=False, default=0)
    # installation_id while queued/running, NULL when finished. Unique, so at
    # most one unfinished run exists per installation.
    running_lock = Column(Integer, nullable=True, unique=True)
    queued_at = Column(UTCDateTime, nullable=False, server_default=func.now())
    started_at = Column(UTCDateTime, nullable=True)
    completed_at = Column(UTCDateTime, nullable=True)
