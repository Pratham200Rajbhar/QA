from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )

    database_url: str
    # Fernet key used to encrypt Clarity API tokens at rest.
    # Must be a URL-safe base64-encoded 32-byte key.
    # Generate: python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    encryption_key: str
    gemini_api_key: str

    # Ingestion hard limits — never bypass these
    clarity_requests_per_project_per_day: int = 10

    # Scheduler tick interval in seconds
    scheduler_tick_seconds: int = 300  # 5 minutes


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
