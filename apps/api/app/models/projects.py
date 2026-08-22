from __future__ import annotations

import enum
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class IngestionStatus(str, enum.Enum):
    healthy = "healthy"
    degraded = "degraded"
    failing = "failing"


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    # Clarity project identifier (as provided by Clarity dashboard)
    clarity_project_id: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    # Clarity API token — stored encrypted via Fernet; never stored plaintext
    encrypted_token: Mapped[str] = mapped_column(Text, nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    ingestion_status: Mapped[str] = mapped_column(
        String(50), default=IngestionStatus.healthy, nullable=False
    )
    last_successful_ingest_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    schedule: Mapped[ProjectIngestionSchedule | None] = relationship(
        "ProjectIngestionSchedule", back_populates="project", uselist=False
    )
    ingestion_runs: Mapped[list] = relationship("IngestionRun", back_populates="project")
    issues: Mapped[list] = relationship("Issue", back_populates="project")


class ProjectIngestionSchedule(Base):
    __tablename__ = "project_ingestion_schedules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("projects.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    next_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    requests_used_today: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    requests_remaining_today: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    last_reset_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Adaptive priority: higher = more frequent ingestion within the daily budget
    priority_score: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    project: Mapped[Project] = relationship("Project", back_populates="schedule")
