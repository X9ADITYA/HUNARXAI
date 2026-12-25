from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/hunarx"
    jwt_secret: str = "change-me"
    integrity_mode: str = "fake"
    integrity_url: str = "http://localhost:8100"
    service_key: str = "change-me"
    frontend_origin: str = "http://localhost:5173"
    worker_mode: str = "api"
    worker_lease_seconds: int = 60
    worker_poll_seconds: float = 1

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
