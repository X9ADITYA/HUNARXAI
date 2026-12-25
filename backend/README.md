# Backend

This app is owned by Aditya.

## Install

```bash
python -m pip install -r requirements.txt
```

## Run migrations

```bash
alembic upgrade head
python scripts/seed_demo.py
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Set `DATABASE_URL` and `TEST_DATABASE_URL` only in the environment or `.env`.

## Background worker

`WORKER_MODE=api` runs the PostgreSQL queue worker inside the API process. Set
`WORKER_MODE=separate` to run it as a separate process with
`python -m app.worker`. Both modes use the same database queue and task lease.
List jobs that exhausted their retries with `python -m app.worker list-stuck`,
then restart one with `python -m app.worker restart-stuck TASK_ID`.
