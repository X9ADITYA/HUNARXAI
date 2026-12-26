"""Runs the real Alembic migrations, which the other tests skip."""
import os
import subprocess
import sys
from pathlib import Path

import pytest
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url

TEST_DATABASE_URL = os.getenv("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(
    not TEST_DATABASE_URL,
    reason="TEST_DATABASE_URL is required; this suite is PostgreSQL-only",
)


def _alembic(*args: str) -> None:
    done = subprocess.run(
        [sys.executable, "-m", "alembic", *args],
        cwd=Path(__file__).resolve().parents[1],
        env={**os.environ, "DATABASE_URL": TEST_DATABASE_URL},
        capture_output=True,
        text=True,
    )
    assert done.returncode == 0, done.stderr[-2000:]


def _empty(engine) -> None:
    with engine.begin() as connection:
        connection.execute(text("DROP SCHEMA IF EXISTS app CASCADE"))
        connection.execute(text("DROP SCHEMA IF EXISTS identity CASCADE"))
        connection.execute(text("DROP TABLE IF EXISTS alembic_version"))


def test_upgrade_works_on_an_empty_and_an_older_database():
    assert make_url(TEST_DATABASE_URL).database == "hunar_test", "refusing to wipe this database"
    engine = create_engine(TEST_DATABASE_URL)
    try:
        _empty(engine)
        _alembic("upgrade", "head")
        _alembic("upgrade", "head")  # a redeploy must be harmless

        _alembic("downgrade", "20261225_0002")  # removes what 0003 to 0005 add
        _alembic("upgrade", "head")

        found = inspect(engine)
        assert "started_at" in {c["name"] for c in found.get_columns("vivas", schema="app")}
        assert {"identity_views", "login_throttles", "worker_heartbeats"} <= set(found.get_table_names(schema="app"))
    finally:
        _empty(engine)
        engine.dispose()
