from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone

import structlog
from tenacity import retry, stop_after_attempt, wait_exponential

logger = structlog.get_logger(__name__)


class GeminiClient:
    """
    Wraps the Gemini API for root-cause + fix suggestions.
    Keys are never logged.
    """

    def __init__(self, api_key: str) -> None:
        self._api_key = api_key
        import google.generativeai as genai  # imported lazily to avoid startup cost if not configured

        genai.configure(api_key=self._api_key)
        self._model = genai.GenerativeModel("gemini-2.0-flash")

    @staticmethod
    def build_fingerprint(dedup_key: str, scoring_version: str) -> str:
        """Cache key: changes when dedup_key or scoring model changes."""
        return hashlib.sha256(f"{dedup_key}:{scoring_version}".encode()).hexdigest()

    @retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=1, min=2, max=60),
        reraise=True,
    )
    def generate_suggestion(
        self,
        page_url: str,
        issue_type: str,
        rage_click_rate: float,
        dead_click_rate: float,
        script_error_rate: float,
        quickback_rate: float,
        severity: str,
        session_count: int,
    ) -> dict[str, str]:
        """
        Returns {"root_cause": "...", "fix_suggestion": "..."}.
        Only called for medium/high severity issues — never for low.
        """
        prompt = (
            f"You are a UX engineer analyzing session analytics data.\n\n"
            f"Page URL: {page_url}\n"
            f"Issue type: {issue_type}\n"
            f"Severity: {severity}\n"
            f"Session volume: {session_count}\n"
            f"Signal rates (0.0–1.0):\n"
            f"  - Script error rate: {script_error_rate:.3f}\n"
            f"  - Rage click rate: {rage_click_rate:.3f}\n"
            f"  - Dead click rate: {dead_click_rate:.3f}\n"
            f"  - Quick-back rate: {quickback_rate:.3f}\n\n"
            f"Provide a concise analysis in JSON with exactly two keys:\n"
            f"  'root_cause': 1–3 sentences on the likely cause.\n"
            f"  'fix_suggestion': 1–3 actionable sentences on how to fix it.\n"
            f"Output only valid JSON. No markdown, no prose outside the JSON."
        )

        logger.info("gemini.generate_start", page_url=page_url, issue_type=issue_type)
        response = self._model.generate_content(prompt)
        raw = response.text.strip()

        # Strip markdown code fences if model adds them
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
            raw = raw.strip()

        parsed = json.loads(raw)
        logger.info("gemini.generate_success", page_url=page_url)
        return {
            "root_cause": parsed.get("root_cause", ""),
            "fix_suggestion": parsed.get("fix_suggestion", ""),
        }
