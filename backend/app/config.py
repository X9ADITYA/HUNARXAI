import sys
from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


# One settings file for the whole project, at the repository root. Real environment
# variables win over it. Tests ignore it, so their results do not depend on your keys.
ENV_FILE = None if "pytest" in sys.modules else Path(__file__).resolve().parent.parent.parent / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore")

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/hunarx"
    jwt_secret: str = "change-me"
    firebase_project_id: str = ""
    reviewer_emails: str = ""
    integrity_mode: str = "fake"
    integrity_url: str = "http://localhost:8100"
    service_key: str = "change-me"
    frontend_origin: str = "http://localhost:5173"
    worker_mode: str = "api"
    worker_lease_seconds: int = 60
    worker_poll_seconds: float = 1
    # Off by default: AI-written challenges had factual errors, so the checked bank is used.
    peer_ai_challenges: bool = False
    # A relay for students whose network blocks direct calls. Blank means none.
    turn_url: str = ""
    turn_username: str = ""
    turn_password: str = ""
    upload_dir: str = str(Path(__file__).resolve().parents[2] / "uploads")

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_postgres_url(cls, value: str) -> str:
        if value.startswith("postgres://"):
            return value.replace("postgres://", "postgresql+psycopg://", 1)
        if value.startswith("postgresql://"):
            return value.replace("postgresql://", "postgresql+psycopg://", 1)
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
