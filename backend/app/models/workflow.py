from sqlalchemy import JSON, Column, Integer, Numeric, String, Text, func, text

from ..database.connection import Base
from ..database.types import UTCDateTime


class Workflow(Base):
    """A marketplace workflow. The workflow *is* the automation (schedule flow):
    its prompt, inputs, required apps and runbook live on this row."""

    __tablename__ = "workflows"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(150), nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String(100), nullable=False)
    price = Column(Numeric(10, 2), nullable=False, default=0.00)
    created_at = Column(UTCDateTime, nullable=False, server_default=text("CURRENT_TIMESTAMP"))

    # Listing state: draft (admin only), published (buyers see it), archived.
    status = Column(String(20), nullable=False, default="draft")

    # Automation definition
    prompt = Column(Text, nullable=True)
    # analyzing -> needs_setup -> runbook_ready -> tested
    automation_status = Column(String(30), nullable=True)
    # [{key, label, type, required, scope: "admin"|"buyer", description}]
    field_schema = Column(JSON, nullable=True)
    # Values of scope="admin" fields; the same for every buyer. Never secrets.
    admin_field_values = Column(JSON, nullable=True)
    # [{toolkit, name, reason, logo_url}] using real Composio slugs
    required_tools = Column(JSON, nullable=True)
    runbook = Column(Text, nullable=True)
    llm_model = Column(String(150), nullable=True)
    last_tested_execution_id = Column(String(36), nullable=True)
    published_at = Column(UTCDateTime, nullable=True)
    created_by = Column(Integer, nullable=True)
    updated_at = Column(UTCDateTime, nullable=True, server_default=func.now(), onupdate=func.now())
