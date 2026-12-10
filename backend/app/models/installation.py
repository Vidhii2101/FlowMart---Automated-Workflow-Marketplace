from sqlalchemy import JSON, Boolean, Column, ForeignKey, Integer, String, UniqueConstraint, func

from ..database.connection import Base
from ..database.types import UTCDateTime


class WorkflowInstallation(Base):
    """A user's runnable copy of a workflow: their input values and pinned accounts.
    The admin's test setup is an installation with is_admin_test=True."""

    __tablename__ = "workflow_installations"
    __table_args__ = (UniqueConstraint("user_id", "workflow_id", name="uq_installation_user_workflow"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    workflow_id = Column(Integer, ForeignKey("workflows.id", ondelete="CASCADE"), nullable=False, index=True)
    is_admin_test = Column(Boolean, nullable=False, default=False)
    field_values = Column(JSON, nullable=True)          # scope="buyer" values
    connected_accounts = Column(JSON, nullable=True)    # {toolkit_slug: [ca_id]}
    connected_toolkits = Column(JSON, nullable=True)    # [toolkit_slug]
    tool_connection_status = Column(JSON, nullable=True)
    status = Column(String(30), nullable=False, default="needs_connection")  # needs_connection | needs_inputs | ready
    last_run_at = Column(UTCDateTime, nullable=True)
    created_at = Column(UTCDateTime, nullable=False, server_default=func.now())
    updated_at = Column(UTCDateTime, nullable=False, server_default=func.now(), onupdate=func.now())
