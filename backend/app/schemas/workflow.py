from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class WorkflowCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    description: str = Field(min_length=5)
    category: str = Field(min_length=2, max_length=100)
    price: Decimal = Field(
        ge=0,
        max_digits=10,
        decimal_places=2
    )


class WorkflowUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    description: str = Field(min_length=5)
    category: str = Field(min_length=2, max_length=100)
    price: Decimal = Field(
        ge=0,
        max_digits=10,
        decimal_places=2
    )


class WorkflowResponse(BaseModel):
    id: int
    name: str
    description: str
    category: str
    price: Decimal
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)