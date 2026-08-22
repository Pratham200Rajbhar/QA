from __future__ import annotations

from datetime import date, datetime, timezone

import structlog
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.ingestion import IngestionRun, RunStatus
from app.models.projects import Project, ProjectIngestionSchedule

logger = structlog.get_logger(__name__)

# Hard cap — enforced here; never bypassed
MAX_REQUESTS_PER_DAY = 10
# New projects get an aggressive bootstrap: fetch on days 1, 2, 3 at short intervals
BOOTSTRAP_DAYS = 3


def reset_daily_budget_if_needed(db: Session, schedule: ProjectIngestionSchedule) -> None:
    """
    If the last reset was before today (UTC), reset the daily counter.
    Called at the start of every scheduler tick.
    """
    today = date.today()
    last_reset = schedule.last_reset_at
    if last_reset is None or last_reset.date() < today:
        schedule.requests_used_today = 0
        schedule.requests_remaining_today = MAX_REQUESTS_PER_DAY
        schedule.last_reset_at = datetime.now(timezone.utc)
        db.flush()
        logger.info(
            "budget.daily_reset",
            project_id=schedule.project_id,
            date=str(today),
        )


def budget_available(schedule: ProjectIngestionSchedule) -> bool:
    """True if the project still has request budget today."""
    return schedule.requests_remaining_today > 0


def consume_budget(db: Session, schedule: ProjectIngestionSchedule, amount: int = 1) -> None:
    """
    Deduct from the daily budget. Raises if this would exceed the hard cap.
    This is the only place the budget is decremented.
    """
    if schedule.requests_remaining_today < amount:
        raise RuntimeError(
            f"Budget cap exceeded for project {schedule.project_id}: "
            f"remaining={schedule.requests_remaining_today}, requested={amount}"
        )
    schedule.requests_used_today += amount
    schedule.requests_remaining_today -= amount
    db.flush()


def is_bootstrap_phase(project: Project) -> bool:
    """
    A project is in bootstrap if it has fewer than BOOTSTRAP_DAYS days of runs.
    During bootstrap we use a fixed eager schedule regardless of priority.
    """
    age_days = (datetime.now(timezone.utc) - project.created_at).days
    return age_days < BOOTSTRAP_DAYS


def compute_priority_score(db: Session, project_id: int) -> float:
    """
    Adaptive priority based on recent traffic volume and recent issue severity.
    Higher priority → scheduled sooner within the day's budget.
    Returns a score > 0 where higher = more urgent.
    """
    from app.models.issues import Issue, Severity  # local import avoids circular deps

    # Weight by avg severity score of open issues in last 7 days
    result = db.query(func.avg(Issue.severity_score)).filter(
        Issue.project_id == project_id,
        Issue.status == "open",
    ).scalar()

    avg_severity = float(result or 0.0)

    # Weight by recent session volume (simple proxy: max session_count across open issues)
    session_result = db.query(func.max(Issue.session_count)).filter(
        Issue.project_id == project_id,
        Issue.status == "open",
    ).scalar()
    session_volume = float(session_result or 0)
    # Normalize session volume influence (cap at 10k sessions = 1.0 contribution)
    session_factor = min(session_volume / 10000.0, 1.0)

    # Combined: severity is dominant, session volume adds a secondary boost
    priority = (avg_severity / 100.0) * 0.7 + session_factor * 0.3
    return max(priority, 0.01)  # never zero — every project eventually runs


def is_due_for_ingestion(
    db: Session,
    project: Project,
    schedule: ProjectIngestionSchedule,
) -> bool:
    """
    Determines if a project should be ingested on this tick.
    Uses idempotency check against ingestion_runs to avoid double-runs after restart.
    """
    now = datetime.now(timezone.utc)

    # Check if a run is already pending/running for today (idempotency guard)
    today_start = datetime.combine(now.date(), datetime.min.time()).replace(tzinfo=timezone.utc)
    existing_run = db.query(IngestionRun).filter(
        IngestionRun.project_id == project.id,
        IngestionRun.scheduled_at >= today_start,
        IngestionRun.status.in_([RunStatus.pending, RunStatus.running, RunStatus.completed]),
    ).first()
    if existing_run is not None:
        return False

    if not budget_available(schedule):
        return False

    if schedule.next_run_at is None:
        return True

    return now >= schedule.next_run_at


def schedule_next_run(
    db: Session,
    schedule: ProjectIngestionSchedule,
    priority_score: float,
    bootstrap: bool,
) -> None:
    """
    Sets next_run_at based on priority or bootstrap schedule.
    Bootstrap: every 8 hours. Normal: spaced evenly over remaining budget slots in the day.
    """
    from datetime import timedelta

    now = datetime.now(timezone.utc)

    if bootstrap:
        # Eager: check every 8 hours during bootstrap
        schedule.next_run_at = now + timedelta(hours=8)
    else:
        # Space remaining runs evenly across the rest of the day, weighted by priority
        remaining = max(schedule.requests_remaining_today, 0)
        if remaining == 0:
            # Budget exhausted — schedule for tomorrow
            tomorrow = datetime.combine(
                (now + timedelta(days=1)).date(), datetime.min.time()
            ).replace(tzinfo=timezone.utc)
            schedule.next_run_at = tomorrow
        else:
            # Distribute remaining slots across remaining hours, priority shifts it earlier
            seconds_left_today = (
                datetime.combine(
                    (now + timedelta(days=1)).date(), datetime.min.time()
                ).replace(tzinfo=timezone.utc)
                - now
            ).total_seconds()
            interval = seconds_left_today / remaining
            # Priority [0,1]: high priority shrinks the interval (run sooner)
            adjusted = interval * (1.0 - priority_score * 0.5)
            schedule.next_run_at = now + timedelta(seconds=max(adjusted, 300))  # min 5 min

    schedule.priority_score = priority_score
    db.flush()
