from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Optional

import structlog
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models.issues import (
    Issue,
    IssueStatus,
    IssueStatusHistory,
    IssueSuggestion,
    Severity,
    SuggestionStatus,
)
from app.schemas.common import PaginatedResponse
from app.schemas.issues import IssueDetail, IssueRead, IssueUpdate, StatusHistoryEntry
from app.schemas.suggestions import SuggestionRead
from app.services.gemini_client import GeminiClient

logger = structlog.get_logger(__name__)
router = APIRouter(prefix="/issues", tags=["issues"])


@router.get("", response_model=PaginatedResponse[IssueRead])
def list_issues(
    project_id: Optional[int] = Query(default=None),
    severity: Optional[str] = Query(default=None, pattern="^(low|medium|high)$"),
    issue_status: Optional[str] = Query(
        default=None,
        alias="status",
        pattern="^(open|investigating|resolved|ignored)$",
    ),
    since: Optional[date] = Query(default=None, description="Filter issues last seen on or after this date"),
    until: Optional[date] = Query(default=None, description="Filter issues last seen on or before this date"),
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> PaginatedResponse[IssueRead]:
    """
    Paginated issue list. Default: open issues, sorted by severity score desc then last_seen desc.
    Never returns an unbounded result set.
    """
    q = db.query(Issue)

    if project_id is not None:
        q = q.filter(Issue.project_id == project_id)

    if severity is not None:
        q = q.filter(Issue.severity == severity)

    # Default to open only when no status filter given
    if issue_status is not None:
        q = q.filter(Issue.status == issue_status)
    else:
        q = q.filter(Issue.status == IssueStatus.open)

    if since is not None:
        since_dt = datetime.combine(since, datetime.min.time()).replace(tzinfo=timezone.utc)
        q = q.filter(Issue.last_seen >= since_dt)

    if until is not None:
        until_dt = datetime.combine(until, datetime.max.time()).replace(tzinfo=timezone.utc)
        q = q.filter(Issue.last_seen <= until_dt)

    total = q.count()
    items = (
        q.order_by(Issue.severity_score.desc(), Issue.last_seen.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    return PaginatedResponse(
        items=[IssueRead.model_validate(i) for i in items],
        total=total,
        limit=limit,
        offset=offset,
        has_more=(offset + len(items)) < total,
    )


@router.get("/{issue_id}", response_model=IssueDetail)
def get_issue(issue_id: int, db: Session = Depends(get_db)) -> IssueDetail:
    issue = _get_issue_or_404(db, issue_id)
    return _build_detail(issue)


@router.patch("/{issue_id}", response_model=IssueRead)
def update_issue(
    issue_id: int,
    payload: IssueUpdate,
    db: Session = Depends(get_db),
) -> IssueRead:
    """Update issue status and log the transition to issue_status_history."""
    issue = _get_issue_or_404(db, issue_id)
    old_status = issue.status

    if old_status == payload.status:
        return IssueRead.model_validate(issue)

    issue.status = payload.status
    history = IssueStatusHistory(
        issue_id=issue.id,
        from_status=old_status,
        to_status=payload.status,
        note=payload.note,
    )
    db.add(history)
    db.commit()
    db.refresh(issue)

    logger.info(
        "issue.status_changed",
        issue_id=issue.id,
        from_status=old_status,
        to_status=payload.status,
    )
    return IssueRead.model_validate(issue)


@router.post("/{issue_id}/suggestion/regenerate", response_model=SuggestionRead)
def regenerate_suggestion(issue_id: int, db: Session = Depends(get_db)) -> SuggestionRead:
    """
    The only user-facing AI action. Forces a fresh Gemini call regardless of cache.
    Only allowed for medium/high severity issues.
    """
    issue = _get_issue_or_404(db, issue_id)

    if issue.severity == Severity.low:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Suggestions are only generated for medium and high severity issues.",
        )

    settings = get_settings()
    gemini = GeminiClient(settings.gemini_api_key)
    fingerprint = GeminiClient.build_fingerprint(issue.dedup_key, issue.scoring_version)

    suggestion = db.query(IssueSuggestion).filter(
        IssueSuggestion.issue_id == issue.id
    ).first()

    if suggestion is None:
        suggestion = IssueSuggestion(
            issue_id=issue.id,
            fingerprint=fingerprint,
            status=SuggestionStatus.pending,
        )
        db.add(suggestion)
        db.flush()

    try:
        result = gemini.generate_suggestion(
            page_url=issue.page_url,
            issue_type=issue.issue_type,
            rage_click_rate=issue.rage_click_rate,
            dead_click_rate=issue.dead_click_rate,
            script_error_rate=issue.script_error_rate,
            quickback_rate=issue.quickback_rate,
            severity=issue.severity,
            session_count=issue.session_count,
        )
        suggestion.root_cause = result["root_cause"]
        suggestion.fix_suggestion = result["fix_suggestion"]
        suggestion.fingerprint = fingerprint
        suggestion.status = SuggestionStatus.completed
        suggestion.failure_reason = None
        suggestion.generated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(suggestion)
        logger.info("suggestion.regenerated", issue_id=issue.id)
    except Exception as exc:
        suggestion.status = SuggestionStatus.failed
        suggestion.failure_reason = str(exc)
        db.commit()
        logger.error("suggestion.regenerate_failed", issue_id=issue.id, error=str(exc))
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to generate suggestion. Please try again.",
        ) from None

    return SuggestionRead.model_validate(suggestion)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _get_issue_or_404(db: Session, issue_id: int) -> Issue:
    issue = db.query(Issue).filter(Issue.id == issue_id).first()
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")
    return issue


def _build_detail(issue: Issue) -> IssueDetail:
    suggestion = None
    if issue.suggestion:
        suggestion = SuggestionRead.model_validate(issue.suggestion)

    history = [
        StatusHistoryEntry.model_validate(h)
        for h in sorted(issue.status_history, key=lambda x: x.transitioned_at, reverse=True)
    ]

    return IssueDetail(
        **IssueRead.model_validate(issue).model_dump(),
        suggestion=suggestion,
        status_history=history,
    )
