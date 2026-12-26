"""Runs the database, integrity service and backend for local work.

    .venv/Scripts/python scripts/dev_server.py

Uses the PostgreSQL bundled with the `pgserver` package when one has been set up
in .venv/pgdata; otherwise it expects a server already running. Ctrl+C stops the
two services (the database keeps running).
"""
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PG_CTL = next((ROOT / ".venv").glob("**/pginstall/bin/pg_ctl*"), None)
PG_DATA = ROOT / ".venv" / "pgdata"


def run(args, folder, env):
    subprocess.run([sys.executable, *args], cwd=ROOT / folder, env=env, check=True)


def main() -> None:
    env = {**os.environ, "INTEGRITY_MODE": "real", "PYTHONIOENCODING": "utf-8"}
    if PG_CTL and PG_DATA.exists():
        status = subprocess.run([PG_CTL, "-D", PG_DATA, "status"], capture_output=True)
        if status.returncode != 0:
            subprocess.run(
                [PG_CTL, "-D", PG_DATA, "-l", PG_DATA / "server.log", "-o", "-p 5432", "-w", "start"], check=True
            )
    run(["-m", "alembic", "upgrade", "head"], "backend", env)
    run(["scripts/seed_demo.py"], "backend", env)
    services = [
        subprocess.Popen([sys.executable, "-m", "uvicorn", app, "--port", port], cwd=ROOT / folder, env=env)
        for folder, app, port in (("integrity", "main:app", "8100"), ("backend", "app.main:app", "8000"))
    ]
    try:
        while all(service.poll() is None for service in services):
            time.sleep(1)
    except KeyboardInterrupt:
        pass
    finally:
        for service in services:
            service.terminate()


if __name__ == "__main__":
    main()
