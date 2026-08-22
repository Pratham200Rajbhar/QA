from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field


class IssueRead(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    project_id: int
    page_url: str
    issue_type: str
    rage_click_rate: float
    dead_click_rate: float
    script_error_rate: float
    quickback_rate: float
    session_count: int
    severity_score: float
    severity: str
    scoring_version: str
    status: str
    first_seen: datetime
    last_seen: datetime
    created_at: datetime
    updated_at: datetime


class IssueDetail(IssueRead):
    """Full issue detail including suggestion and status history."""

    suggestion: SuggestionRead | None = None
    status_history: list[StatusHistoryEntry] = []


class IssueUpdate(BaseModel):
    status: str = Field(..., pattern="^(open|investigating|resolved|ignored)$")
    note: str | None = Field(default=None, max_length=1000)


class StatusHistoryEntry(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    from_status: str | None
    to_status: str
    transitioned_at: datetime
    note: str | None


# Forward ref resolution
from app.schemas.suggestions import SuggestionRead  # noqa: E402

IssueDetail.model_rebuild()
