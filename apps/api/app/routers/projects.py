from __future__ import annotations

from datetime import datetime, timezone

import structlog
from cryptography.fernet import Fernet
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models.ingestion import IngestionRun, RunStatus
from app.models.issues import Issue, IssueStatus
from app.models.projects import IngestionStatus, Project, ProjectIngestionSchedule
from app.schemas.projects import ProjectCreate, ProjectRead, ProjectStatusRead, ProjectUpdate

logger = structlog.get_logger(__name__)
router = APIRouter(prefix="/projects", tags=["projects"])


def _encrypt_token(plaintext: str) -> str:
    settings = get_settings()
    fernet = Fernet(settings.encryption_key.encode())
    return fernet.encrypt(plaintext.encode()).decode()


@router.post("", response_model=ProjectRead, status_code=status.HTTP_201_CREATED)
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)) -> ProjectRead:
    """Register a new project and auto-enroll it in the ingestion scheduler."""
    existing = db.query(Project).filter(
        Project.clarity_project_id == payload.clarity_project_id
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A project with this Clarity project ID already exists.",
        )

    encrypted = _encrypt_token(payload.clarity_token)
    project = Project(
        clarity_project_id=payload.clarity_project_id,
        name=payload.name,
        encrypted_token=encrypted,
    )
    db.add(project)
    db.flush()

    # Auto-enroll in scheduler — new projects start in bootstrap phase
    schedule = ProjectIngestionSchedule(
        project_id=project.id,
        requests_used_today=0,
        requests_remaining_today=10,
        last_reset_at=datetime.now(timezone.utc),
        next_run_at=datetime.now(timezone.utc),  # eligible immediately
        priority_score=1.0,
    )
    db.add(schedule)
    db.commit()
    db.refresh(project)

    logger.info("project.created", project_id=project.id, name=project.name)
    return _enrich_project(db, project)


@router.get("", response_model=list[ProjectRead])
def list_projects(db: Session = Depends(get_db)) -> list[ProjectRead]:
    projects = db.query(Project).order_by(Project.created_at.desc()).all()
    return [_enrich_project(db, p) for p in projects]


@router.get("/{project_id}/status", response_model=ProjectStatusRead)
def get_project_status(project_id: int, db: Session = Depends(get_db)) -> ProjectStatusRead:
    project = _get_project_or_404(db, project_id)
    schedule = db.query(ProjectIngestionSchedule).filter(
        ProjectIngestionSchedule.project_id == project_id
    ).first()

    last_run = (
        db.query(IngestionRun)
        .filter(IngestionRun.project_id == project_id)
        .order_by(IngestionRun.scheduled_at.desc())
        .first()
    )

    # Count consecutive trailing failures
    recent_runs = (
        db.query(IngestionRun)
        .filter(IngestionRun.project_id == project_id)
        .order_by(IngestionRun.scheduled_at.desc())
        .limit(10)
        .all()
    )
    consecutive = 0
    for r in recent_runs:
        if r.status == RunStatus.failed:
            consecutive += 1
        else:
            break

    return ProjectStatusRead(
        project_id=project.id,
        ingestion_status=project.ingestion_status,
        last_successful_ingest_at=project.last_successful_ingest_at,
        requests_used_today=schedule.requests_used_today if schedule else 0,
        requests_remaining_today=schedule.requests_remaining_today if schedule else 0,
        next_run_at=schedule.next_run_at if schedule else None,
        consecutive_failures=consecutive,
        last_run_at=last_run.completed_at if last_run else None,
        last_run_status=last_run.status if last_run else None,
    )


@router.patch("/{project_id}", response_model=ProjectRead)
def update_project(
    project_id: int,
    payload: ProjectUpdate,
    db: Session = Depends(get_db),
) -> ProjectRead:
    project = _get_project_or_404(db, project_id)
    if payload.name is not None:
        project.name = payload.name
    if payload.is_active is not None:
        project.is_active = payload.is_active
    db.commit()
    db.refresh(project)
    return _enrich_project(db, project)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _get_project_or_404(db: Session, project_id: int) -> Project:
    project = db.query(Project).filter(Project.id == project_id).first()
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    return project


def _enrich_project(db: Session, project: Project) -> ProjectRead:
    """Attach schedule fields and open issue count to the read schema."""
    schedule = db.query(ProjectIngestionSchedule).filter(
        ProjectIngestionSchedule.project_id == project.id
    ).first()

    open_count = db.query(func.count(Issue.id)).filter(
        Issue.project_id == project.id,
        Issue.status == IssueStatus.open,
    ).scalar() or 0

    return ProjectRead(
        id=project.id,
        clarity_project_id=project.clarity_project_id,
        name=project.name,
        is_active=project.is_active,
        ingestion_status=project.ingestion_status,
        last_successful_ingest_at=project.last_successful_ingest_at,
        created_at=project.created_at,
        updated_at=project.updated_at,
        requests_used_today=schedule.requests_used_today if schedule else 0,
        requests_remaining_today=schedule.requests_remaining_today if schedule else 10,
        next_run_at=schedule.next_run_at if schedule else None,
        open_issue_count=open_count,
    )
