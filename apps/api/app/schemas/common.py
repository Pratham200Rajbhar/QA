from __future__ import annotations

from typing import Generic, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class PaginatedResponse(BaseModel, Generic[T]):
    """Cursor-based paginated response envelope."""

    items: list[T]
    total: int | None = None  # optional, expensive on large tables
    limit: int
    offset: int
    has_more: bool
