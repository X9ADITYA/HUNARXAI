from types import SimpleNamespace

import pytest
from sqlalchemy.engine import make_url

from app import reset_demo


def test_reset_refuses_without_explicit_environment_flag(monkeypatch):
    monkeypatch.delenv("ALLOW_DEMO_RESET", raising=False)

    def database_must_not_be_opened():
        pytest.fail("Reset must refuse before opening a database connection.")

    monkeypatch.setattr(reset_demo, "SessionLocal", database_must_not_be_opened)
    with pytest.raises(SystemExit, match="ALLOW_DEMO_RESET=true"):
        reset_demo.reset_demo()


def test_reset_refuses_nonlocal_database_even_with_flag(monkeypatch):
    monkeypatch.setenv("ALLOW_DEMO_RESET", "true")
    monkeypatch.setattr(
        reset_demo,
        "engine",
        SimpleNamespace(url=make_url("postgresql://example.invalid/hunar_prod")),
    )

    def database_must_not_be_opened():
        pytest.fail("Reset must refuse before opening a nonlocal database connection.")

    monkeypatch.setattr(reset_demo, "SessionLocal", database_must_not_be_opened)
    with pytest.raises(SystemExit, match="local PostgreSQL database hunar_test"):
        reset_demo.reset_demo()
