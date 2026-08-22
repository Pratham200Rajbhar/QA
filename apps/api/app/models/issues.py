from __future__ import annotations

import enum
from datetime import datetime

from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class Severity(str, enum.Enum):
    low = "low"
    medium = "medium"
    high = "high"


class IssueStatus(str, enum.Enum):
    open = "open"
    investigating = "investigating"
    resolved = "resolved"
    ignored = "ignored"


class SuggestionStatus(str, enum.Enum):
    pending = "pending"
    completed = "completed"
    failed = "failed"


class Issue(Base):
    """
    Normalized, deduplicated per project+URL+issue_type.
    dedup_key = sha256(project_id + page_url + issue_type).
    """

    __tablename__ = "issues"
    __table_args__ = (UniqueConstraint("dedup_key", name="uq_issues_dedup_key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    dedup_key: Mapped[str] = mapped_column(String(64), nullable=False)
    page_url: Mapped[str] = mapped_column(Text, nullable=False)
    issue_type: Mapped[str] = mapped_column(String(100), nullable=False)

    # Normalized signal rates (0.0–1.0 fractions of sessions affected)
    rage_click_rate: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    dead_click_rate: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    script_error_rate: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    quickback_rate: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)

    session_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Deterministic 0–100 score; never computed by AI
    severity_score: Mapped[float] = mapped_column(Float, nullable=False)
    severity: Mapped[str] = mapped_column(String(20), nullable=False)
    scoring_version: Mapped[str] = mapped_column(String(50), nullable=False)

    status: Mapped[str] = mapped_column(String(50), default=IssueStatus.open, nullable=False)

    first_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    last_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    project: Mapped = relationship("Project", back_populates="issues")
    status_history: Mapped[list] = relationship("IssueStatusHistory", back_populates="issue")
    suggestion: Mapped[IssueSuggestion | None] = relationship(
        "IssueSuggestion", back_populates="issue", uselist=False
    )


class IssueStatusHistory(Base):
    """Audit log for every status transition on an issue."""

    __tablename__ = "issue_status_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    issue_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("issues.id", ondelete="CASCADE"), nullable=False, index=True
    )
    from_status: Mapped[str | None] = mapped_column(String(50), nullable=True)
    to_status: Mapped[str] = mapped_column(String(50), nullable=False)
    transitioned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    note: Mapped[str | None] = mapped_column(Text, nullable=True)

    issue: Mapped[Issue] = relationship("Issue", back_populates="status_history")


class IssueSuggestion(Base):
    """Gemini-generated root cause + fix suggestion, cached by issue fingerprint."""

    __tablename__ = "issue_suggestions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    issue_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("issues.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    # sha256(dedup_key + scoring_version) — changes when the issue signal changes materially
    fingerprint: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    root_cause: Mapped[str | None] = mapped_column(Text, nullable=True)
    fix_suggestion: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default=SuggestionStatus.pending, nullable=False)
    failure_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    generated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    issue: Mapped[Issue] = relationship("Issue", back_populates="suggestion")
