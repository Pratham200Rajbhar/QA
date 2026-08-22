from __future__ import annotations

import json

import structlog
from sqlalchemy.orm import Session

from app.models.config import ScoringConfig
from app.models.issues import Issue, Severity

logger = structlog.get_logger(__name__)

# Default weights if no scoring_config row exists yet
_DEFAULT_WEIGHTS = {
    "script_error": 0.40,
    "rage_click": 0.35,
    "dead_click": 0.15,
    "quickback": 0.10,
}
_DEFAULT_THRESHOLDS = {
    "low_max": 33,
    "medium_max": 66,
}
_DEFAULT_VERSION = "v1.0"


def _load_active_config(db: Session) -> tuple[dict, dict, str]:
    """Load the most recent effective scoring config. Falls back to defaults."""
    config = (
        db.query(ScoringConfig)
        .order_by(ScoringConfig.effective_from.desc())
        .first()
    )
    if config is None:
        return _DEFAULT_WEIGHTS, _DEFAULT_THRESHOLDS, _DEFAULT_VERSION

    return (
        json.loads(config.weights_json),
        json.loads(config.thresholds_json),
        config.version,
    )


def compute_severity_score(
    rage_click_rate: float,
    dead_click_rate: float,
    script_error_rate: float,
    quickback_rate: float,
    weights: dict,
) -> float:
    """
    Deterministic 0–100 score. Rates are 0.0–1.0 fractions.
    Scores clamp to [0, 100].
    """
    raw = (
        script_error_rate * weights.get("script_error", 0.40)
        + rage_click_rate * weights.get("rage_click", 0.35)
        + dead_click_rate * weights.get("dead_click", 0.15)
        + quickback_rate * weights.get("quickback", 0.10)
    )
    # Normalize: max raw value is 1.0 (all rates = 1.0), scale to 0–100
    return min(max(raw * 100, 0.0), 100.0)


def score_to_severity(score: float, thresholds: dict) -> Severity:
    low_max: int = thresholds.get("low_max", 33)
    medium_max: int = thresholds.get("medium_max", 66)
    if score <= low_max:
        return Severity.low
    if score <= medium_max:
        return Severity.medium
    return Severity.high


def score_issue(
    db: Session,
    rage_click_rate: float,
    dead_click_rate: float,
    script_error_rate: float,
    quickback_rate: float,
) -> tuple[float, Severity, str]:
    """
    Returns (score, severity, scoring_version) for an issue's signal rates.
    Reads weights/thresholds from the DB each time so config changes take effect
    without a restart.
    """
    weights, thresholds, version = _load_active_config(db)
    score = compute_severity_score(
        rage_click_rate, dead_click_rate, script_error_rate, quickback_rate, weights
    )
    severity = score_to_severity(score, thresholds)
    logger.debug(
        "scoring.computed",
        score=round(score, 2),
        severity=severity,
        version=version,
    )
    return score, severity, version
