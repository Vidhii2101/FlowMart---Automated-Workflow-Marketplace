from sqlalchemy import Column, ForeignKey, Integer, String, Text, func

from ..database.connection import Base
from ..database.types import UTCDateTime


class ContactMessage(Base):
    """A message sent from the Contact page."""

    __tablename__ = "contact_messages"

    id = Column(Integer, primary_key=True)
    name = Column(String(100), nullable=False)
    email = Column(String(150), nullable=False)
    subject = Column(String(150), nullable=False)
    message = Column(Text, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    status = Column(String(20), nullable=False, default="new")  # new | read
    created_at = Column(UTCDateTime, nullable=False, server_default=func.now())
