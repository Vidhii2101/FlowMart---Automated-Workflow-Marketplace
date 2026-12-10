from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class WorkflowCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    description: str = Field(min_length=5)
    category: str = Field(min_length=2, max_length=100)
    price: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    # The schedule flow prompt: what this workflow automates, in plain language.
    prompt: str = Field(min_length=10, max_length=5000)


class WorkflowUpdate(BaseModel):
    """Listing fields only. The automation is changed through /admin/workflows/{id}/automation."""
    name: str = Field(min_length=2, max_length=150)
    description: str = Field(min_length=5)
    category: str = Field(min_length=2, max_length=100)
    price: Decimal = Field(ge=0, max_digits=10, decimal_places=2)


class WorkflowResponse(BaseModel):
    id: int
    name: str
    description: str
    category: str
    price: Decimal
    created_at: datetime
    status: str
    automation_status: Optional[str] = None
    required_tools: Optional[list] = None

    model_config = ConfigDict(from_attributes=True)
