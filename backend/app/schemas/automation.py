from typing import Any, Optional

from pydantic import BaseModel, Field


class AnalyzeRequest(BaseModel):
    prompt: Optional[str] = Field(default=None, max_length=5000)


class SetupRequest(BaseModel):
    field_schema: Optional[list[dict[str, Any]]] = None
    admin_field_values: Optional[dict[str, Any]] = None
    test_field_values: Optional[dict[str, Any]] = None
    connection_ids: Optional[list[int]] = None
    regenerate: bool = False


class ConnectRequest(BaseModel):
    toolkit: str = Field(min_length=2, max_length=100)


class BuyerSetupRequest(BaseModel):
    field_values: Optional[dict[str, Any]] = None
    connection_ids: Optional[list[int]] = None
