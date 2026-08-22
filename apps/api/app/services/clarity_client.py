from __future__ import annotations

import json
from datetime import datetime, timezone

import httpx
import structlog
from tenacity import retry, stop_after_attempt, wait_exponential

logger = structlog.get_logger(__name__)

CLARITY_BASE_URL = "https://www.clarity.ms/api/v1"


class ClarityAPIError(Exception):
    """Raised for non-transient Clarity API errors (e.g. 401, 403)."""

    def __init__(self, status_code: int, message: str) -> None:
        self.status_code = status_code
        super().__init__(message)


class ClarityClient:
    """
    Wraps the Clarity project-live-insights endpoint.
    Tokens are always masked in logs — never printed in full.
    """

    def __init__(self, token: str) -> None:
        # Keep the raw token private; expose only a masked form for logging
        self._token = token
        self._masked = f"{token[:4]}***{token[-4:]}" if len(token) >= 8 else "***"

    @retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=1, min=2, max=30),
        reraise=True,
    )
    def fetch_live_insights(
        self,
        project_id: str,
        num_of_days: int,
        dimensions: list[str] | None = None,
    ) -> dict:
        """
        Calls Clarity project-live-insights API.
        numOfDays: 1, 2, or 3 (Clarity only retains 3 days).
        dimensions: up to 3 dimension names (dimension1, dimension2, dimension3).
        """
        if num_of_days not in {1, 2, 3}:
            raise ValueError(f"num_of_days must be 1, 2, or 3 — got {num_of_days}")

        params: dict[str, str | int] = {"numOfDays": num_of_days}
        if dimensions:
            for i, dim in enumerate(dimensions[:3], start=1):
                params[f"dimension{i}"] = dim

        bound_log = logger.bind(
            project_id=project_id,
            token_masked=self._masked,
            num_of_days=num_of_days,
            dimensions=dimensions,
        )

        url = f"{CLARITY_BASE_URL}/projects/{project_id}/live-insights"
        bound_log.info("clarity.fetch_start", url=url)

        with httpx.Client(timeout=30.0) as client:
            response = client.get(
                url,
                headers={"Authorization": f"Bearer {self._token}"},
                params=params,
            )

        fetched_at = datetime.now(timezone.utc)

        if response.status_code == 200:
            bound_log.info("clarity.fetch_success", http_status=200)
            return {
                "body": response.json(),
                "http_status": 200,
                "fetched_at": fetched_at,
                "dimension_combo": ",".join(dimensions) if dimensions else None,
                "num_of_days": num_of_days,
            }

        # 401/403 are not transient — don't retry
        if response.status_code in {401, 403}:
            bound_log.warning(
                "clarity.auth_error",
                http_status=response.status_code,
            )
            raise ClarityAPIError(response.status_code, f"Clarity auth failed: {response.status_code}")

        # 4xx other than auth — log and raise to trigger retry
        bound_log.warning("clarity.fetch_error", http_status=response.status_code)
        response.raise_for_status()

        # Unreachable but satisfies type checker
        return {}
