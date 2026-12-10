from sqlalchemy import Column, ForeignKey, Integer, String, func

from ..database.connection import Base
from ..database.types import UTCDateTime


class ConnectionStatus:
    INITIATED = 0
    ACTIVE = 1
    DISCONNECTED = 2


class UserToolConnection(Base):
    """One connected external account (Composio connected account) owned by a user."""

    __tablename__ = "user_tool_connections"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    toolkit_slug = Column(String(100), nullable=False)
    connected_account_id = Column(String(100), nullable=False, unique=True)
    account_label = Column(String(150), nullable=True)
    status = Column(Integer, nullable=False, default=ConnectionStatus.INITIATED)
    created_at = Column(UTCDateTime, nullable=False, server_default=func.now())
    updated_at = Column(UTCDateTime, nullable=False, server_default=func.now(), onupdate=func.now())
