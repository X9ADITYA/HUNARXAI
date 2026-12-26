from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, LargeBinary, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Person(Base):
    __tablename__ = "people"
    __table_args__ = {"schema": "identity"}

    id: Mapped[str] = mapped_column(String, primary_key=True)
    candidate_code: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String, nullable=False)
    email: Mapped[str] = mapped_column(String, nullable=False)
    phone: Mapped[str] = mapped_column(String, nullable=False)
    college: Mapped[str] = mapped_column(String, nullable=False)
    college_tier: Mapped[int] = mapped_column(Integer, nullable=False)
    marks: Mapped[float] = mapped_column(Float, nullable=False)
    resume_keywords: Mapped[str] = mapped_column(Text, nullable=False)


class Resume(Base):
    __tablename__ = "resumes"
    __table_args__ = {"schema": "identity"}

    person_id: Mapped[str] = mapped_column(ForeignKey("identity.people.id"), primary_key=True)
    content: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
