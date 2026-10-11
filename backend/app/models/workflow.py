from sqlalchemy import Column, Integer, String, Text, Numeric, TIMESTAMP, text
from ..database.connection import Base


class Workflow(Base):
    __tablename__ = "workflows"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)

    name = Column(String(150), nullable=False)

    description = Column(Text, nullable=False)

    category = Column(String(100), nullable=False)

    price = Column(Numeric(10, 2), nullable=False, default=0.00)

    created_at = Column(
        TIMESTAMP,
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP")
    )