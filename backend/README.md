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

Set `DATABASE_URL` and `TEST_DATABASE_URL` only in the environment or the `.env` file at the repository root.

## Demo reset

`python -m app.reset_demo` clears and reseeds the `app` and `identity` schemas.
It refuses to run unless `ALLOW_DEMO_RESET=true`, and it also refuses any
database other than local PostgreSQL `hunar_test`. Leave the flag unset or
`false` everywhere else. Do not point this command at shared or deployed data.

## Background worker

`WORKER_MODE=api` runs the PostgreSQL queue worker inside the API process. Set
`WORKER_MODE=separate` to run it as a separate process with
`python -m app.worker`. Both modes use the same database queue and task lease.
List jobs that exhausted their retries with `python -m app.worker list-stuck`,
then restart one with `python -m app.worker restart-stuck TASK_ID`.

## Authentication, ownership, and input limits

| Endpoint(s) | Login and user type | Ownership check | Request limits |
|---|---|---|---|
| `GET /health` | Public operational probe | None | No request body; reports database, recent worker heartbeat, and integrity health |
| `POST /api/auth/demo-login` | Public; demo users only | N/A | `userId`: 1-100 characters; 60 requests per source IP per minute |
| `GET /api/roles`, `GET /api/lessons`, `GET /api/jobs` | Student | N/A | `roleId` is optional on lessons; at most 100 characters |
| `POST /api/practice/{id}/run` | Student | N/A | `code`: 20,000 characters; one run per student every 3 seconds across all run endpoints |
| `POST /api/jobs/{id}/apply` | Student | Attempt must belong to student, be passed, and match the job role | `attemptId`: 1-100 characters |
| `/api/attempts` and `/api/attempts/{id}*` (including draft, run, submit, events, snapshot, result, and viva endpoints) | Student | Attempt must belong to student; snapshot event must belong to that attempt | Code/drafts/viva text: 20,000 characters; at most 10 submitted answers; 50 events per batch; event detail text: 200 characters; run throttle: one per 3 seconds; five realtime tokens per attempt; JPEG upload: 100 KiB and 20 snapshots per attempt |
| `GET /api/invites`, `POST /api/invites/{id}/respond` | Student | Invite candidate code must match student | Decision is `accept` or `decline`; path IDs: 1-100 characters |
| `/api/employer/jobs*` and `/api/employer/invites*` | Employer | Jobs and invites must belong to the employer; identity is returned only after acceptance | Candidate code: 1-20 characters; outcome reason: at most 1,000 characters |
| `/api/reviews*` | Reviewer | Snapshot must belong to the requested review | Decision reason: 20-2,000 characters |
| `/api/peer/sessions*` (list, join, leave, room, signals, audio, video, own report) | Student (the list also reviewer) | Room, signals, recordings and report need a joined student; signals reach only the current partner | Signal data: 64 KiB; audio piece: 600 KiB, 60 per student and phase, until 90 seconds after the phase; video piece: 900 KiB, same count, until 10 minutes after; 40 places |
| `POST /api/peer/sessions`, `/api/peer/sessions/{id}/reports`, `/api/peer/audio/{audioId}`, `/api/peer/video/{videoId}` | Reviewer | N/A | Start must be timezone-aware and within the next year |

The run throttle is an atomic PostgreSQL upsert so concurrent requests cannot
bypass it. The demo-login throttle keys a one-minute window by a SHA-256 hash
of the connecting IP; raw IP addresses are not stored. Rate-limit responses use
the contract's `WRONG_STATE` error because the fixed contract has no separate
rate-limit code.

All string path IDs are limited to 1-100 characters, candidate-code path
segments to 1-20 characters, and level path numbers to 1-3.
All API write request bodies are capped at 1 MiB; snapshot multipart requests
are capped at 101 KiB including multipart framing.

## OpenAPI comparison and contract follow-up

`app.openapi()` starts with FastAPI's route schema and aligns path parameters,
security, request bodies, and response schemas with `../contracts/openapi.yaml`.
The operational `/health` route is intentionally omitted from the public
contract document. Invalid request bodies are documented as the backend's
standard `{error: {code, message}}` envelope (`422`, `VALIDATION`).
`tests/test_prompt6_readiness.py` verifies generated routes and validates live
PostgreSQL replies against the contract schemas.

The initial comparison found and the backend now corrects these mismatches:

| Difference | Backend correction |
|---|---|
| Path placeholders: `attempt_id`, `job_id`, `invite_id`, `review_id`, and `practice_id` vs contract `id`; `level_number` vs `n`; `candidate_code` vs `candidateCode`; `client_id` vs `clientId`; `snapshot_id` vs `snapshotId` | OpenAPI path and parameter names are normalized without changing the HTTP URLs |
| Auth appeared as an optional `authorization` header rather than the contract's global Bearer scheme | Use `HTTPBearer` and publish `bearerAuth`; demo login is explicitly public |
| `GET /api/lessons` required `roleId` while the contract makes it optional | `roleId` is optional and an omitted value returns lessons across roles |
| FastAPI inferred empty `200` object/list item shapes for untyped handler returns | Public response schemas are taken from the contract and real replies are schema-validated |
| Generated `422` described FastAPI's `detail` body; runtime uses `{error: {code, message}}`; demo-login omitted `401` | Publish contract `Error` schema for `422` and preserve demo-login `401` |
| `/health` appeared as a generated-only public path | Keep it available to Railway but exclude it from the public API schema |

The contract owner must still add response entries for the backend's documented
business error codes (`FORBIDDEN`/`IDENTITY_LOCKED` 403, `NOT_FOUND` 404,
`NO_ATTEMPTS_LEFT`/`WRONG_STATE`/`NOT_PASSED`/`INVITE_EXPIRED` 409, and
`RUNNER_BUSY` 503) to `../contracts/openapi.yaml`.
The contract currently defines the common error-code enum but declares only
the demo-login `401`; editing that root-owned contract is outside this folder.
Input limits listed above are backend safeguards and are not all represented
as schema constraints in the root contract. The contract owner should add
these constraints to the corresponding request and path schemas.
The existing catch-all exception handler still maps unexpected server failures
to `VALIDATION`/`422`; a correct `500` response needs a contract-owned internal
error code before the backend can change that behavior.

## Railway

Set the Railway API service root to the repository root. Configure its
pre-deploy command to run migrations once:

```bash
cd backend && alembic upgrade head
```

Install backend requirements with:

```bash
python -m pip install -r backend/requirements.txt
```

Start the API with:

```bash
cd backend && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}
```

For a separate Railway worker service, use the same database and service
settings, set `WORKER_MODE=separate`, and start it with:

```bash
cd backend && exec python -m app.worker
```

Use these environment variable names; provide secret values only in Railway's
environment settings:

| Name | Purpose |
|---|---|
| `DATABASE_URL` | Railway PostgreSQL URL; `postgres://` and `postgresql://` are normalized to the installed psycopg driver |
| `JWT_SECRET` | Backend signing key |
| `INTEGRITY_MODE` | `real` in deployment |
| `INTEGRITY_URL` | Integrity service base URL |
| `SERVICE_KEY` | Backend-to-integrity credential |
| `FRONTEND_ORIGIN` | Deployed frontend origin |
| `WORKER_MODE` | `separate` when using the separate worker service |
| `WORKER_LEASE_SECONDS` | Queue task lease duration |
| `WORKER_POLL_SECONDS` | Queue poll interval |
| `PORT` | Supplied by Railway |
| `ALLOW_DEMO_RESET` | Keep unset or `false` in Railway |

The API readiness probe returns `503` if the database, recent worker heartbeat,
or integrity health check is unavailable. Health replies contain no credentials.

## Validation

Run from `backend` with `TEST_DATABASE_URL` set to local PostgreSQL
`hunar_test`:

```bash
python -m pytest -q
ruff check app tests alembic
```

The readiness suite also runs 30 simultaneous student draft saves followed by
30 simultaneous submissions and prints the slowest response in each phase and
the number of failed replies.
