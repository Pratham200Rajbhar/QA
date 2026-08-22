from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel


class SuggestionRead(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    issue_id: int
    root_cause: str | None
    fix_suggestion: str | None
    status: str
    failure_reason: str | None
    generated_at: datetime | None
    created_at: datetime
    updated_at: datetime
