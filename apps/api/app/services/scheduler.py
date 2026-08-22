from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone

import structlog
from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import SessionLocal
from app.models.ingestion import IngestionRun, RawSnapshot, RunStatus
from app.models.issues import Issue, IssueSuggestion, Severity, SuggestionStatus
from app.models.projects import IngestionStatus, Project, ProjectIngestionSchedule
from app.models.config import SchedulerHeartbeat
from app.services import budget_planner as bp
from app.services.clarity_client import ClarityAPIError, ClarityClient
from app.services.gemini_client import GeminiClient
from app.services.scoring import score_issue

logger = structlog.get_logger(__name__)

# After this many consecutive failures, mark project as failing
CONSECUTIVE_FAILURE_THRESHOLD = 3

scheduler = BackgroundScheduler()


# ---------------------------------------------------------------------------
# Heartbeat
# ---------------------------------------------------------------------------

def _update_heartbeat(db: Session) -> None:
    heartbeat = db.query(SchedulerHeartbeat).first()
    now = datetime.now(timezone.utc)
    if heartbeat is None:
        heartbeat = SchedulerHeartbeat(last_tick_at=now, scheduler_version="1.0")
        db.add(heartbeat)
    else:
        heartbeat.last_tick_at = now
    db.commit()


# ---------------------------------------------------------------------------
# Normalization helpers
# ---------------------------------------------------------------------------

def _make_dedup_key(project_id: int, page_url: str, issue_type: str) -> str:
    raw = f"{project_id}:{page_url}:{issue_type}"
    return hashlib.sha256(raw.encode()).hexdigest()


def _extract_issues_from_snapshot(
    raw_body: dict,
    project_id: int,
) -> list[dict]:
    """
    Parses Clarity live-insights response into normalized issue dicts.
    Returns a list of dicts with keys matching Issue model fields.
    """
    results = []
    pages = raw_body.get("pages", [])
    for page in pages:
        url = page.get("url", "")
        session_count = int(page.get("sessions", 0))
        if session_count == 0:
            continue

        # Clarity returns counts; normalize to rates
        rage = page.get("rageclicks", 0) / session_count
        dead = page.get("deadclicks", 0) / session_count
        script = page.get("errors", 0) / session_count
        quickback = page.get("quickbacks", 0) / session_count

        # A page is an issue if any signal is non-zero
        if rage + dead + script + quickback == 0:
            continue

        # Determine the dominant issue type (highest weighted signal)
        signals = {
            "script_error": script * 0.40,
            "rage_click": rage * 0.35,
            "dead_click": dead * 0.15,
            "quickback": quickback * 0.10,
        }
        issue_type = max(signals, key=signals.get)  # type: ignore[arg-type]

        results.append(
            {
                "page_url": url,
                "issue_type": issue_type,
                "rage_click_rate": rage,
                "dead_click_rate": dead,
                "script_error_rate": script,
                "quickback_rate": quickback,
                "session_count": session_count,
                "dedup_key": _make_dedup_key(project_id, url, issue_type),
            }
        )
    return results


# ---------------------------------------------------------------------------
# Gemini suggestion queueing
# ---------------------------------------------------------------------------

def _queue_suggestion(db: Session, issue: Issue) -> None:
    """
    Creates or resets a suggestion record for medium/high issues.
    Skips if current fingerprint already has a completed suggestion (cache hit).
    """
    settings = get_settings()
    fingerprint = GeminiClient.build_fingerprint(issue.dedup_key, issue.scoring_version)

    existing = db.query(IssueSuggestion).filter(
        IssueSuggestion.issue_id == issue.id
    ).first()

    if existing and existing.fingerprint == fingerprint and existing.status == SuggestionStatus.completed:
        logger.info("suggestion.cache_hit", issue_id=issue.id, fingerprint=fingerprint)
        return

    if existing is None:
        suggestion = IssueSuggestion(
            issue_id=issue.id,
            fingerprint=fingerprint,
            status=SuggestionStatus.pending,
        )
        db.add(suggestion)
        db.flush()
        existing = suggestion

    # Generate synchronously in the scheduler thread (acceptable for background work)
    try:
        gemini = GeminiClient(settings.gemini_api_key)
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
        existing.root_cause = result["root_cause"]
        existing.fix_suggestion = result["fix_suggestion"]
        existing.fingerprint = fingerprint
        existing.status = SuggestionStatus.completed
        existing.failure_reason = None
        existing.generated_at = datetime.now(timezone.utc)
        db.commit()
        logger.info("suggestion.generated", issue_id=issue.id)
    except Exception as exc:
        existing.status = SuggestionStatus.failed
        existing.failure_reason = str(exc)
        db.commit()
        logger.warning("suggestion.failed", issue_id=issue.id, error=str(exc))


# ---------------------------------------------------------------------------
# Core ingestion run
# ---------------------------------------------------------------------------

def _run_ingestion_for_project(
    db: Session,
    project: Project,
    schedule: ProjectIngestionSchedule,
    run: IngestionRun,
) -> None:
    log = logger.bind(project_id=project.id, ingestion_run_id=run.id)

    settings = get_settings()
    from cryptography.fernet import Fernet

    fernet = Fernet(settings.encryption_key.encode())
    token = fernet.decrypt(project.encrypted_token.encode()).decode()
    client = ClarityClient(token)

    run.started_at = datetime.now(timezone.utc)
    run.status = RunStatus.running
    db.flush()

    try:
        # Fetch with URL dimension for per-page breakdown
        result = client.fetch_live_insights(
            project_id=project.clarity_project_id,
            num_of_days=3,
            dimensions=["url"],
        )
        bp.consume_budget(db, schedule, amount=1)
        run.requests_used = 1

        # Store raw snapshot
        snapshot = RawSnapshot(
            ingestion_run_id=run.id,
            dimension_combo=result.get("dimension_combo"),
            num_of_days=result["num_of_days"],
            response_body=json.dumps(result["body"]),
            fetched_at=result["fetched_at"],
            http_status=result["http_status"],
        )
        db.add(snapshot)
        db.flush()

        # Normalize + deduplicate issues
        raw_issues = _extract_issues_from_snapshot(result["body"], project.id)
        now = datetime.now(timezone.utc)
        medium_high_issues: list[Issue] = []

        for issue_data in raw_issues:
            score, severity, version = score_issue(
                db,
                issue_data["rage_click_rate"],
                issue_data["dead_click_rate"],
                issue_data["script_error_rate"],
                issue_data["quickback_rate"],
            )

            existing = db.query(Issue).filter(
                Issue.dedup_key == issue_data["dedup_key"]
            ).first()

            if existing is None:
                new_issue = Issue(
                    project_id=project.id,
                    dedup_key=issue_data["dedup_key"],
                    page_url=issue_data["page_url"],
                    issue_type=issue_data["issue_type"],
                    rage_click_rate=issue_data["rage_click_rate"],
                    dead_click_rate=issue_data["dead_click_rate"],
                    script_error_rate=issue_data["script_error_rate"],
                    quickback_rate=issue_data["quickback_rate"],
                    session_count=issue_data["session_count"],
                    severity_score=score,
                    severity=severity,
                    scoring_version=version,
                    status="open",
                    first_seen=now,
                    last_seen=now,
                )
                db.add(new_issue)
                db.flush()
                if severity in {Severity.medium, Severity.high}:
                    medium_high_issues.append(new_issue)
            else:
                # Update signals and re-score
                existing.rage_click_rate = issue_data["rage_click_rate"]
                existing.dead_click_rate = issue_data["dead_click_rate"]
                existing.script_error_rate = issue_data["script_error_rate"]
                existing.quickback_rate = issue_data["quickback_rate"]
                existing.session_count = issue_data["session_count"]
                existing.severity_score = score
                existing.severity = severity
                existing.scoring_version = version
                existing.last_seen = now
                db.flush()
                if severity in {Severity.medium, Severity.high}:
                    medium_high_issues.append(existing)

        run.status = RunStatus.completed
        run.completed_at = datetime.now(timezone.utc)
        project.last_successful_ingest_at = now
        project.ingestion_status = IngestionStatus.healthy
        db.commit()

        log.info("ingestion.completed", issues_found=len(raw_issues))

        # Queue Gemini suggestions after committing (so issue IDs are stable)
        for issue in medium_high_issues:
            with SessionLocal() as suggestion_db:
                _queue_suggestion(suggestion_db, issue)

    except ClarityAPIError as exc:
        run.status = RunStatus.failed
        run.error_message = f"Clarity auth error: {exc}"
        run.completed_at = datetime.now(timezone.utc)
        # Auth failures mark the project degraded immediately
        project.ingestion_status = IngestionStatus.failing
        db.commit()
        log.error("ingestion.auth_failed", error=str(exc))
    except Exception as exc:
        run.status = RunStatus.failed
        run.error_message = str(exc)
        run.completed_at = datetime.now(timezone.utc)
        db.commit()
        log.error("ingestion.failed", error=str(exc))
        _check_and_mark_failing(db, project)


def _check_and_mark_failing(db: Session, project: Project) -> None:
    """
    Count recent consecutive failures and update ingestion_status.
    """
    recent_runs = (
        db.query(IngestionRun)
        .filter(IngestionRun.project_id == project.id)
        .order_by(IngestionRun.scheduled_at.desc())
        .limit(CONSECUTIVE_FAILURE_THRESHOLD)
        .all()
    )
    all_failed = all(r.status == RunStatus.failed for r in recent_runs)
    if len(recent_runs) >= CONSECUTIVE_FAILURE_THRESHOLD and all_failed:
        project.ingestion_status = IngestionStatus.failing
        logger.warning("project.marked_failing", project_id=project.id)
    elif any(r.status == RunStatus.failed for r in recent_runs):
        project.ingestion_status = IngestionStatus.degraded
    db.commit()


# ---------------------------------------------------------------------------
# Scheduler tick
# ---------------------------------------------------------------------------

def _scheduler_tick() -> None:
    """
    Called every SCHEDULER_TICK_SECONDS. Processes all active projects that are
    due for ingestion this tick.
    """
    with SessionLocal() as db:
        try:
            _update_heartbeat(db)

            projects = db.query(Project).filter(Project.is_active.is_(True)).all()
            for project in projects:
                schedule = db.query(ProjectIngestionSchedule).filter(
                    ProjectIngestionSchedule.project_id == project.id
                ).first()
                if schedule is None:
                    continue

                bp.reset_daily_budget_if_needed(db, schedule)

                if not bp.is_due_for_ingestion(db, project, schedule):
                    continue

                # Create ingestion run record before calling the API (idempotency anchor)
                run = IngestionRun(
                    project_id=project.id,
                    scheduled_at=datetime.now(timezone.utc),
                    status=RunStatus.pending,
                )
                db.add(run)
                db.commit()
                db.refresh(run)

                logger.info("scheduler.starting_run", project_id=project.id, run_id=run.id)
                _run_ingestion_for_project(db, project, schedule, run)

                # Schedule the next run for this project
                bootstrap = bp.is_bootstrap_phase(project)
                priority = bp.compute_priority_score(db, project.id)
                bp.schedule_next_run(db, schedule, priority_score=priority, bootstrap=bootstrap)
                db.commit()

        except Exception as exc:
            logger.error("scheduler.tick_error", error=str(exc))


# ---------------------------------------------------------------------------
# Lifecycle
# ---------------------------------------------------------------------------

def start_scheduler() -> None:
    settings = get_settings()
    scheduler.add_job(
        _scheduler_tick,
        "interval",
        seconds=settings.scheduler_tick_seconds,
        id="clarity_ingestion_tick",
        replace_existing=True,
        max_instances=1,  # never run overlapping ticks
    )
    scheduler.start()
    logger.info("scheduler.started", tick_seconds=settings.scheduler_tick_seconds)


def stop_scheduler() -> None:
    if scheduler.running:
        scheduler.shutdown(wait=False)
        logger.info("scheduler.stopped")
