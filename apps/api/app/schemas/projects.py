from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field, field_validator


class ProjectCreate(BaseModel):
    clarity_project_id: str = Field(..., min_length=1, max_length=255)
    name: str = Field(..., min_length=1, max_length=255)
    # Plaintext token — encrypted before persisting; never returned in responses
    clarity_token: str = Field(..., min_length=1)


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    is_active: bool | None = None


class ProjectRead(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    clarity_project_id: str
    name: str
    is_active: bool
    ingestion_status: str
    last_successful_ingest_at: datetime | None
    created_at: datetime
    updated_at: datetime

    # Derived from related schedule — populated by router
    requests_used_today: int = 0
    requests_remaining_today: int = 10
    next_run_at: datetime | None = None
    open_issue_count: int = 0


class ProjectStatusRead(BaseModel):
    model_config = {"from_attributes": True}

    project_id: int
    ingestion_status: str
    last_successful_ingest_at: datetime | None
    requests_used_today: int
    requests_remaining_today: int
    next_run_at: datetime | None
    # Count of consecutive failed runs (computed by router)
    consecutive_failures: int = 0
    last_run_at: datetime | None = None
    last_run_status: str | None = None
