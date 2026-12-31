import asyncio
import copy
import hashlib
import io
import logging
import warnings
from contextlib import asynccontextmanager
from datetime import timedelta
from pathlib import Path
import secrets
from typing import Annotated, Literal
import uuid

import httpx
import jwt
import yaml
from fastapi import (
    Depends,
    FastAPI,
    File,
    HTTPException,
    Path as PathParameter,
    Query,
    Request,
    UploadFile,
)
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.utils import get_openapi
from fastapi.responses import JSONResponse, Response
from PIL import Image, UnidentifiedImageError

from sqlalchemy import case, delete, func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.auth import create_token, get_current_user
from app.config import get_settings
from app.db import SessionLocal, get_db
from app.errors import api_error, validation_handler
from app import admin, firebase, hiring, live_test, peer, results, teach
from app.integrity_client import IntegrityUnavailable, integrity_post, integrity_post_sync
from app.models import (
    Answer,
    Application,
    Attempt,
    AttemptLevel,
    Event,
    Flag,
    IdentityView,
    Job,
    LateAnswer,
    LevelSubmission,
    Lesson,
    Review,
    ReviewDecision,
    Role,
    RunThrottle,
    Score,
    Snapshot,
    User,
    Viva,
    VivaAnswer,
    Invite,
    LiveApplication,
    LoginThrottle,
    WorkerHeartbeat,
)
from app.permissions import require_type
from app.request_limits import RequestBodyLimitMiddleware
from app.schemas import (
    AdminCodeRequest,
    AttemptCreateRequest,
    DemoLoginRequest,
    FirebaseLoginRequest,
    DraftRequest,
    EventBatchRequest,
    LevelSubmitRequest,
    PracticeRunRequest,
    RunRequest,
    VivaAnswerRequest,
    VivaChangeRequest,
    VivaRunRequest,
    ApplyRequest,
    InviteRequest,
    InviteRespondRequest,
    OutcomeRequest,
    ReviewDecisionRequest,
)
from app.clock import utc_now
from app.status import set_attempt_status, set_review_decision_status
from app.task_queue import enqueue_task, process_one_task
from app.identity_vault import register_person, hide_identity_for_candidate, resume_ranks, revealed_identity

def expired_level_sweep() -> None:
    db = SessionLocal()
    try:
        attempts = db.scalars(
            select(Attempt)
            .where(Attempt.status == "in_progress", Attempt.current_level.is_not(None))
            .with_for_update(skip_locked=True)
        ).all()
        now = utc_now()
        for attempt in attempts:
            close_expired_level(db, attempt, now)
    except Exception:
        db.rollback()
        logger.error("Expired-level background check failed.")
    finally:
        db.close()


async def expired_level_worker() -> None:
    while True:
        try:
            await asyncio.to_thread(process_one_task)
        except Exception:
            logger.error("Background queue poll failed.")
        await asyncio.sleep(get_settings().worker_poll_seconds)


@asynccontextmanager
async def lifespan(application: FastAPI):
    task = None
    if get_settings().worker_mode == "api":
        task = asyncio.create_task(expired_level_worker())
    try:
        yield
    finally:
        if task is not None:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass


app = FastAPI(title="HunarX Backend", version="1.0.0", lifespan=lifespan)
logger = logging.getLogger(__name__)
settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_exception_handler(RequestValidationError, validation_handler)
app.add_middleware(RequestBodyLimitMiddleware)

_OPENAPI_PATH_PARAMETER_NAMES = {
    "practice_id": "id",
    "attempt_id": "id",
    "level_number": "n",
    "client_id": "clientId",
    "job_id": "id",
    "candidate_code": "candidateCode",
    "invite_id": "id",
    "review_id": "id",
    "snapshot_id": "snapshotId",
    "live_test_id": "id",
    "step_id": "stepId",
    "session_id": "id",
    "audio_id": "audioId",
    "video_id": "videoId",
}


def _contract_openapi() -> dict:
    if app.openapi_schema is not None:
        return app.openapi_schema

    schema = get_openapi(title=app.title, version=app.version, routes=app.routes)
    contract_file = Path(__file__).resolve().parents[2] / "contracts" / "openapi.yaml"
    contract = yaml.safe_load(contract_file.read_text(encoding="utf-8"))
    paths = {}
    for path, operations in schema["paths"].items():
        if path == "/health":
            continue
        normalized_path = path
        for generated_name, contract_name in _OPENAPI_PATH_PARAMETER_NAMES.items():
            normalized_path = normalized_path.replace(
                "{" + generated_name + "}",
                "{" + contract_name + "}",
            )
        if normalized_path in paths:
            raise RuntimeError(f"Duplicate OpenAPI path after normalization: {normalized_path}")
        for operation in operations.values():
            for parameter in operation.get("parameters", []):
                if parameter.get("in") == "path":
                    parameter["name"] = _OPENAPI_PATH_PARAMETER_NAMES.get(
                        parameter["name"],
                        parameter["name"],
                    )
        paths[normalized_path] = operations
    if set(paths) != set(contract["paths"]):
        raise RuntimeError("FastAPI routes differ from the public OpenAPI contract.")
    schema["openapi"] = contract["openapi"]
    schema["info"] = copy.deepcopy(contract["info"])
    schema["servers"] = copy.deepcopy(contract.get("servers", []))
    schema["security"] = copy.deepcopy(contract.get("security", []))
    schema["paths"] = paths
    schema["components"] = copy.deepcopy(contract["components"])
    error_content = {
        "description": "Request validation error",
        "content": {"application/json": {"schema": {"$ref": "#/components/schemas/Error"}}},
    }
    for path, generated_operations in list(paths.items()):
        contract_operations = copy.deepcopy(contract["paths"][path])
        generated_methods = {
            candidate
            for candidate in generated_operations
            if candidate in {"get", "post", "put", "patch", "delete"}
        }
        contract_methods = {
            candidate
            for candidate in contract_operations
            if candidate in {"get", "post", "put", "patch", "delete"}
        }
        if generated_methods != contract_methods:
            raise RuntimeError(f"FastAPI methods differ from the contract at {path}.")
        for method in generated_methods:
            contract_operations[method]["responses"]["422"] = copy.deepcopy(error_content)
        paths[path] = contract_operations
    app.openapi_schema = schema
    return schema


app.openapi = _contract_openapi

live_test.register(app)
results.register(app)
hiring.register(app)
peer.register(app)
admin.register(app)
teach.register(app)

PathId = Annotated[str, PathParameter(min_length=1, max_length=100)]
CandidatePath = Annotated[str, PathParameter(min_length=1, max_length=20)]
LevelNumberPath = Annotated[int, PathParameter(ge=1, le=3)]


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled backend request failure.")
    return api_error("VALIDATION", "The request could not be completed.")


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    code = exc.detail if exc.detail in {"UNAUTHENTICATED", "FORBIDDEN", "NOT_FOUND"} else "VALIDATION"
    message = {
        "UNAUTHENTICATED": "Missing or bad token.",
        "FORBIDDEN": "Wrong user type or owner.",
        "NOT_FOUND": "Does not exist.",
        "VALIDATION": str(exc.detail),
    }[code]
    return api_error(code, message)


@app.get("/health", include_in_schema=False)
def health(db: Session = Depends(get_db)):
    database_status = "ok"
    worker_status = "unavailable"
    integrity_status = "unavailable"

    try:
        db.execute(select(1))
        heartbeat = db.get(WorkerHeartbeat, "queue")
        heartbeat_ttl = timedelta(seconds=max(10, get_settings().worker_lease_seconds))
        if heartbeat is not None and utc_now() - heartbeat.last_seen_at <= heartbeat_ttl:
            worker_status = "ok"
    except SQLAlchemyError:
        db.rollback()
        database_status = "unavailable"

    if database_status == "ok":
        if get_settings().integrity_mode == "fake":
            integrity_status = "ok"
        else:
            try:
                response = httpx.get(
                    f"{get_settings().integrity_url.rstrip('/')}/health",
                    timeout=2,
                )
                response.raise_for_status()
                integrity = response.json()
                if (
                    isinstance(integrity, dict)
                    and integrity.get("status") == "ok"
                    and integrity.get("judge0") == "ok"
                    and integrity.get("ai") == "ok"
                ):
                    integrity_status = "ok"
            except (httpx.HTTPError, ValueError):
                integrity_status = "unavailable"

    healthy = all(
        status == "ok"
        for status in (database_status, worker_status, integrity_status)
    )
    return JSONResponse(
        status_code=200 if healthy else 503,
        content={
            "status": "ok" if healthy else "degraded",
            "database": database_status,
            "worker": worker_status,
            "integrity": integrity_status,
        },
    )


def _login_attempt_count(db: Session, client_key: str, now) -> int:
    cutoff = now - timedelta(minutes=1)
    db.execute(
        delete(LoginThrottle).where(
            LoginThrottle.window_started_at < now - timedelta(hours=24)
        )
    )
    statement = (
        pg_insert(LoginThrottle)
        .values(client_key=client_key, window_started_at=now, attempts=1)
        .on_conflict_do_update(
            index_elements=[LoginThrottle.client_key],
            set_={
                "window_started_at": case(
                    (LoginThrottle.window_started_at <= cutoff, now),
                    else_=LoginThrottle.window_started_at,
                ),
                "attempts": case(
                    (LoginThrottle.window_started_at <= cutoff, 1),
                    else_=LoginThrottle.attempts + 1,
                ),
            },
        )
        .returning(LoginThrottle.attempts)
    )
    attempts = db.scalar(statement)
    db.commit()
    return attempts or 0


def _allow_run(db: Session, user: User, now) -> bool:
    statement = (
        pg_insert(RunThrottle)
        .values(
            id=f"throttle_{uuid.uuid4().hex}",
            user_id=user.id,
            last_run_at=now,
        )
        .on_conflict_do_update(
            index_elements=[RunThrottle.user_id],
            set_={"last_run_at": now},
            where=RunThrottle.last_run_at <= now - timedelta(seconds=3),
        )
        .returning(RunThrottle.user_id)
    )
    allowed = db.scalar(statement) is not None
    db.commit()
    return allowed


@app.post("/api/auth/demo-login")
def demo_login(
    payload: DemoLoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    client_address = request.client.host if request.client is not None else "unknown"
    client_key = hashlib.sha256(client_address.encode("utf-8")).hexdigest()
    if _login_attempt_count(db, client_key, utc_now()) > 60:
        return api_error("WRONG_STATE", "Too many login attempts. Try again later.")

    user = db.get(User, payload.userId)
    if user is None:
        return api_error("UNAUTHENTICATED", "This user is not a seeded demo user.")
    if not get_settings().allows_demo(user.type):
        return api_error("UNAUTHENTICATED", "The demo login is off here. Sign in with your account.")
    return {
        "token": create_token(user),
        "user": {"id": user.id, "type": user.type, "candidateCode": user.candidate_code},
    }


MAX_CODE_TRIES = 10  # in one minute, for everyone together, so changing address does not help guessing


def _plain_code(value: str) -> bytes:
    return "".join(c for c in value.lower() if c.isalnum()).encode("utf-8")


@app.post("/api/auth/admin-code")
def admin_code_login(payload: AdminCodeRequest, db: Session = Depends(get_db)):
    """The admin panel's code. It gives a reviewer account of its own."""
    wanted = _plain_code(get_settings().admin_code)
    if not wanted:
        return api_error("WRONG_STATE", "The admin code is not set up on the server.")
    if _login_attempt_count(db, "admin-code", utc_now()) > MAX_CODE_TRIES:
        return api_error("WRONG_STATE", "Too many tries. Wait a minute and try again.")
    if not secrets.compare_digest(_plain_code(payload.code), wanted):
        return api_error("UNAUTHENTICATED", "This code is not right.")
    db.execute(pg_insert(User).values(id="admin", type="reviewer", candidate_code=None).on_conflict_do_nothing())
    db.commit()
    user = db.get(User, "admin")
    return {"token": create_token(user), "user": {"id": user.id, "type": user.type, "candidateCode": None}}


def _new_candidate_code(db: Session) -> str:
    letters = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"  # nothing that reads as another
    while True:
        value = "C-" + "".join(secrets.choice(letters) for _ in range(4))
        if db.scalar(select(User.id).where(User.candidate_code == value)) is None:
            return value


@app.post("/api/auth/firebase")
def firebase_login(payload: FirebaseLoginRequest, request: Request, db: Session = Depends(get_db)):
    project_id = get_settings().firebase_project_id
    if not project_id:
        return api_error("WRONG_STATE", "Firebase login is not set up on the server.")
    client_address = request.client.host if request.client is not None else "unknown"
    client_key = hashlib.sha256(client_address.encode("utf-8")).hexdigest()
    if _login_attempt_count(db, client_key, utc_now()) > 60:
        return api_error("WRONG_STATE", "Too many login attempts. Try again later.")
    try:
        claims = firebase.verify(payload.idToken, project_id)
    except firebase.KeysUnavailable:
        return api_error("RUNNER_BUSY", "Could not reach Google to check the sign-in. Try again.")
    except jwt.PyJWTError:
        return api_error("UNAUTHENTICATED", "This sign-in could not be verified.")

    user_id = "fb_" + claims["sub"]
    user = db.get(User, user_id)
    # Reviewers are named in the settings, and only a verified email counts.
    reviewers = {e.strip().lower() for e in get_settings().reviewer_emails.split(",") if e.strip()}
    if claims.get("email_verified") and str(claims.get("email", "")).lower() in reviewers:
        if user is None:
            user = User(id=user_id, type="reviewer", candidate_code=None)
            db.add(user)
            db.commit()
    if user is None:
        # The account type is chosen once. Reviewers are never self-registered.
        candidate = _new_candidate_code(db) if payload.accountType == "student" else None
        user = User(id=user_id, type=payload.accountType, candidate_code=candidate)
        db.add(user)
        if candidate:
            register_person(db, user_id, candidate, str(claims.get("name") or ""), str(claims.get("email") or ""))
        db.commit()
    return {
        "token": create_token(user),
        "user": {"id": user.id, "type": user.type, "candidateCode": user.candidate_code},
    }


@app.get("/api/roles")
def roles(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    rows = db.scalars(select(Role).order_by(Role.id)).all()
    return [
        {"id": row.id, "name": row.name, "active": row.active, "attemptsLeft": 2 if user.type == "student" else 0}
        for row in rows
    ]


@app.get("/api/lessons")
def lessons(
    roleId: str | None = Query(default=None, max_length=100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"student"})
    query = select(Lesson)
    if roleId is not None:
        query = query.where(Lesson.role_id == roleId)
    rows = db.scalars(query.order_by(Lesson.id)).all()
    return [
        {"id": row.id, "title": row.title, "body": row.body, "practice": row.practice}
        for row in rows
    ]


@app.post("/api/practice/{practice_id}/run")
async def practice_run(
    practice_id: PathId,
    payload: PracticeRunRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"student"})
    if not _allow_run(db, user, utc_now()):
        return api_error("RUNNER_BUSY", "Please wait before running again.")
    try:
        return await integrity_post("/integrity/practice-run", {"practiceId": practice_id, "code": payload.code})
    except IntegrityUnavailable:
        return api_error("RUNNER_BUSY", "Judge0 is slow or unavailable.")


@app.get("/api/jobs")
def jobs(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    rows = db.scalars(select(Job).where(Job.role_id.is_not(None)).order_by(Job.id)).all()
    reply = []
    for row in rows:
        can_apply = False
        applied = False
        if user.type == "student":
            application = db.scalar(
                select(Application).where(
                    Application.student_id == user.id,
                    Application.job_id == row.id,
                )
            )
            applied = application is not None
            if not applied:
                attempt = db.scalar(
                    select(Attempt).where(
                        Attempt.user_id == user.id,
                        Attempt.role_id == row.role_id,
                        Attempt.status == "passed",
                    ).order_by(Attempt.number.desc())
                )
                can_apply = attempt is not None
        reply.append(
            {
                "id": row.id,
                "title": row.title,
                "company": row.company,
                "roleId": row.role_id,
                "canApply": can_apply,
                "applied": applied,
            }
        )
    return reply


@app.post("/api/jobs/{job_id}/apply")
def apply_for_job(
    job_id: PathId,
    payload: ApplyRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"student"})
    job = db.scalar(select(Job).where(Job.id == job_id))
    if job is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")

    existing = db.scalar(
        select(Application).where(
            Application.student_id == user.id,
            Application.job_id == job_id,
        )
    )
    if existing is not None:
        return {"applicationId": existing.id}

    attempt = db.scalar(select(Attempt).where(Attempt.id == payload.attemptId))
    if (
        attempt is None
        or attempt.user_id != user.id
        or attempt.role_id != job.role_id
        or attempt.status != "passed"
    ):
        return api_error("NOT_PASSED", "The attempt has not passed.")

    application = Application(
        id=f"app_{uuid.uuid4().hex}",
        student_id=user.id,
        job_id=job_id,
        attempt_id=attempt.id,
    )
    db.add(application)
    db.commit()
    return {"applicationId": application.id}


def _owned_employer_job(db: Session, job_id: str, user: User) -> Job:
    require_type(user, {"employer"})
    job = db.scalar(select(Job).where(Job.id == job_id))
    if job is None or job.employer_id != user.id:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return job


def _passed_application_attempt(db: Session, application: Application) -> Attempt | None:
    attempt = db.get(Attempt, application.attempt_id)
    if attempt is not None and attempt.status == "passed":
        return attempt
    return None


def _human_cleared(db: Session, attempt_id: str) -> bool:
    decision = db.scalar(
        select(ReviewDecision)
        .where(
            ReviewDecision.review_id.in_(select(Review.id).where(Review.attempt_id == attempt_id)),
            ReviewDecision.decision == "clear",
        )
        .limit(1)
    )
    if decision is not None:
        return True
    review = db.scalar(select(Review).where(Review.attempt_id == attempt_id))
    return review is not None and review.status.lower() in {"clear", "cleared"}


@app.get("/api/invites")
def student_invites(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    if user.candidate_code is None:
        return []
    now = utc_now()
    rows = db.scalars(
        select(Invite)
        .where(Invite.candidate_code == user.candidate_code)
        .order_by(Invite.sent_at.desc(), Invite.id)
    ).all()
    reply = []
    for invite in rows:
        if invite.status == "pending" and now >= invite.expires_at:
            invite.status = "expired"
    db.commit()
    for invite in rows:
        job = db.get(Job, invite.job_id)
        reply.append(
            {
                "id": invite.id,
                "jobTitle": job.title if job else "",
                "company": job.company if job else "",
                "status": invite.status,
                "sentAt": invite.sent_at.isoformat().replace("+00:00", "Z"),
                "expiresAt": invite.expires_at.isoformat().replace("+00:00", "Z"),
            }
        )
    return reply


@app.post("/api/invites/{invite_id}/respond")
def respond_to_invite(
    invite_id: PathId,
    payload: InviteRespondRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"student"})
    invite = db.scalar(select(Invite).where(Invite.id == invite_id).with_for_update())
    if (
        invite is None
        or user.candidate_code is None
        or invite.candidate_code != user.candidate_code
    ):
        raise HTTPException(status_code=404, detail="NOT_FOUND")

    now = utc_now()
    if invite.status == "pending" and now >= invite.expires_at:
        invite.status = "expired"
        db.commit()
    if invite.status != "pending":
        if invite.status == "expired" or now >= invite.expires_at:
            return api_error("INVITE_EXPIRED", "The invite has expired.")
        return api_error("WRONG_STATE", "The invite has already been answered.")

    invite.status = "accepted" if payload.decision == "accept" else "declined"
    db.commit()
    job = db.get(Job, invite.job_id)
    return {
        "id": invite.id,
        "jobTitle": job.title if job else "",
        "company": job.company if job else "",
        "status": invite.status,
        "sentAt": invite.sent_at.isoformat().replace("+00:00", "Z"),
        "expiresAt": invite.expires_at.isoformat().replace("+00:00", "Z"),
    }


@app.get("/api/employer/jobs")
def employer_jobs(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"employer"})
    jobs = db.scalars(
        select(Job)
        .where(Job.employer_id == user.id, Job.role_id.is_not(None))
        .order_by(Job.id)
    ).all()
    reply = []
    for job in jobs:
        applicant_count = db.scalar(
            select(func.count(Application.id)).where(Application.job_id == job.id)
        ) or 0
        reply.append({"id": job.id, "title": job.title, "applicants": applicant_count})
    return reply


@app.get("/api/employer/jobs/{job_id}/candidates")
def employer_candidates(
    job_id: PathId,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    job = _owned_employer_job(db, job_id, user)
    applications = db.scalars(
        select(Application).where(Application.job_id == job.id).order_by(Application.id)
    ).all()
    cards = []
    for application in applications:
        attempt = _passed_application_attempt(db, application)
        if attempt is None:
            continue
        student = db.get(User, application.student_id)
        candidate_code = student.candidate_code if student else None
        if not candidate_code:
            continue
        score = db.scalar(select(Score).where(Score.attempt_id == attempt.id))
        if score is None:
            continue
        invite = db.scalar(
            select(Invite).where(
                Invite.job_id == job.id,
                Invite.candidate_code == candidate_code,
            )
        )
        cards.append(
            {
                "candidateCode": candidate_code,
                "total": score.total,
                "breakdown": score.breakdown,
                "integrity": "reviewed" if _human_cleared(db, attempt.id) else "clear",
                "reason": {
                    "en": hide_identity_for_candidate(db, candidate_code, score.reason.get("en", "")),
                    "hi": hide_identity_for_candidate(db, candidate_code, score.reason.get("hi", "")),
                },
                "inviteStatus": invite.status if invite else None,
            }
        )
    cards.sort(key=lambda card: (-card["total"], card["candidateCode"]))
    return cards


@app.get("/api/employer/jobs/{job_id}/candidates/{candidate_code}")
def employer_blind_report(
    job_id: PathId,
    candidate_code: CandidatePath,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    job = _owned_employer_job(db, job_id, user)
    student = db.scalar(select(User).where(User.candidate_code == candidate_code))
    if student is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    application = db.scalar(
        select(Application).where(
            Application.job_id == job.id,
            Application.student_id == student.id,
        )
    )
    if application is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    attempt = _passed_application_attempt(db, application)
    score = db.scalar(select(Score).where(Score.attempt_id == application.attempt_id)) if attempt else None
    if attempt is None or score is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")

    invite = db.scalar(
        select(Invite).where(
            Invite.job_id == job.id,
            Invite.candidate_code == candidate_code,
        )
    )
    work = []
    for level in db.scalars(
        select(AttemptLevel).where(AttemptLevel.attempt_id == attempt.id).order_by(AttemptLevel.number)
    ).all():
        submitted = db.scalar(
            select(LevelSubmission).where(
                LevelSubmission.attempt_id == attempt.id,
                LevelSubmission.level_number == level.number,
            ).order_by(LevelSubmission.submitted_at.desc())
        )
        submitted_answers = submitted.answers if submitted else {}
        answers = submitted_answers or {
            answer.question_id: answer.value
            for answer in db.scalars(select(Answer).where(Answer.attempt_id == attempt.id)).all()
        }
        question_scores = {
            item.get("questionId"): item
            for item in score.question_scores
            if isinstance(item, dict)
        }
        for question in level.public.get("questions", []):
            question_id = question["id"]
            prompt = hide_identity_for_candidate(
                db,
                candidate_code,
                str(question.get("prompt", {}).get("en", "")),
            )
            code = hide_identity_for_candidate(
                db,
                candidate_code,
                str(answers.get(question_id, "")),
            )
            qscore = question_scores.get(question_id, {})
            work.append(
                {
                    "questionId": question_id,
                    "prompt": {
                        "en": prompt,
                        "hi": hide_identity_for_candidate(
                            db,
                            candidate_code,
                            str(question.get("prompt", {}).get("hi", "")),
                        ),
                    },
                    "code": code,
                    "score": qscore.get("score", 0),
                    "max": qscore.get("max", question.get("points", 0)),
                }
            )

    viva = db.scalar(select(Viva).where(Viva.attempt_id == attempt.id))
    transcript = []
    if viva is not None:
        questions = {question["id"]: question for question in viva.questions or []}
        for answer in db.scalars(
            select(VivaAnswer).where(VivaAnswer.viva_id == viva.id).order_by(VivaAnswer.id)
        ).all():
            question = questions.get(answer.question_id)
            question_text = question.get("text", {}) if question else {}
            transcript.append(
                {
                    "question": {
                        "en": hide_identity_for_candidate(db, candidate_code, str(question_text.get("en", ""))),
                        "hi": hide_identity_for_candidate(db, candidate_code, str(question_text.get("hi", ""))),
                    },
                    "answer": hide_identity_for_candidate(db, candidate_code, answer.text),
                }
            )

    return {
        "candidateCode": candidate_code,
        "total": score.total,
        "breakdown": score.breakdown,
        "integrity": "reviewed" if _human_cleared(db, attempt.id) else "clear",
        "reason": {
            "en": hide_identity_for_candidate(db, candidate_code, score.reason.get("en", "")),
            "hi": hide_identity_for_candidate(db, candidate_code, score.reason.get("hi", "")),
        },
        "inviteStatus": invite.status if invite else None,
        "work": work,
        "viva": {"changePassed": score.change_passed, "transcript": transcript},
    }


@app.get("/api/employer/jobs/{job_id}/invites")
def employer_invites(
    job_id: PathId,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    job = _owned_employer_job(db, job_id, user)
    now = utc_now()
    rows = db.scalars(
        select(Invite).where(Invite.job_id == job.id).order_by(Invite.sent_at, Invite.id)
    ).all()
    reply = []
    for invite in rows:
        if invite.status == "pending" and now >= invite.expires_at:
            invite.status = "expired"
    db.commit()
    for invite in rows:
        reply.append(
            {
                "id": invite.id,
                "jobId": invite.job_id,
                "candidateCode": invite.candidate_code,
                "status": invite.status,
                "sentAt": invite.sent_at.isoformat().replace("+00:00", "Z"),
                "expiresAt": invite.expires_at.isoformat().replace("+00:00", "Z"),
                "outcome": invite.outcome,
                "outcomeReason": invite.outcome_reason,
            }
        )
    return reply


@app.post("/api/employer/jobs/{job_id}/invites")
def send_invite(
    job_id: PathId,
    payload: InviteRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    job = _owned_employer_job(db, job_id, user)
    existing = db.scalar(
        select(Invite).where(
            Invite.job_id == job.id,
            Invite.candidate_code == payload.candidateCode,
        )
    )
    if existing is not None:
        return {
            "id": existing.id,
            "jobId": existing.job_id,
            "candidateCode": existing.candidate_code,
            "status": existing.status,
            "sentAt": existing.sent_at.isoformat().replace("+00:00", "Z"),
            "expiresAt": existing.expires_at.isoformat().replace("+00:00", "Z"),
            "outcome": existing.outcome,
            "outcomeReason": existing.outcome_reason,
        }

    student = db.scalar(select(User).where(User.candidate_code == payload.candidateCode))
    application = None
    if student is not None:
        application = db.scalar(
            select(Application).where(
                Application.job_id == job.id,
                Application.student_id == student.id,
            )
        )
    live_application = None
    if student is not None:
        live_application = db.scalar(
            select(LiveApplication).where(
                LiveApplication.job_id == job.id,
                LiveApplication.student_id == student.id,
            )
        )
    if live_application is None and (
        application is None or _passed_application_attempt(db, application) is None
    ):
        raise HTTPException(status_code=404, detail="NOT_FOUND")

    now = utc_now()
    invite = Invite(
        id=f"invite_{uuid.uuid4().hex}",
        job_id=job.id,
        candidate_code=payload.candidateCode,
        employer_id=user.id,
        status="pending",
        sent_at=now,
        expires_at=now + timedelta(hours=72),
    )
    db.add(invite)
    db.commit()
    return {
        "id": invite.id,
        "jobId": invite.job_id,
        "candidateCode": invite.candidate_code,
        "status": invite.status,
        "sentAt": invite.sent_at.isoformat().replace("+00:00", "Z"),
        "expiresAt": invite.expires_at.isoformat().replace("+00:00", "Z"),
        "outcome": invite.outcome,
        "outcomeReason": invite.outcome_reason,
    }


@app.get("/api/employer/invites/{invite_id}/identity")
def reveal_identity(
    invite_id: PathId,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"employer"})
    invite = db.scalar(select(Invite).where(Invite.id == invite_id))
    job = db.get(Job, invite.job_id) if invite is not None else None
    if (
        invite is None
        or job is None
        or invite.employer_id != user.id
        or job.employer_id != user.id
        or invite.status != "accepted"
    ):
        return api_error("IDENTITY_LOCKED", "Identity is available only after the student accepts.")

    db.add(
        IdentityView(
            id=f"iview_{uuid.uuid4().hex}",
            invite_id=invite.id,
            employer_id=user.id,
            viewed_at=utc_now(),
        )
    )
    db.commit()
    identity = revealed_identity(db, invite.candidate_code)
    if identity is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return identity


@app.post("/api/employer/invites/{invite_id}/outcome")
def record_invite_outcome(
    invite_id: PathId,
    payload: OutcomeRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"employer"})
    invite = db.scalar(select(Invite).where(Invite.id == invite_id).with_for_update())
    job = db.get(Job, invite.job_id) if invite is not None else None
    if (
        invite is None
        or job is None
        or invite.employer_id != user.id
        or job.employer_id != user.id
    ):
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    if invite.status != "accepted":
        return api_error("IDENTITY_LOCKED", "The outcome is available only after acceptance.")
    if payload.outcome == "not_interviewed" and len(payload.reason.strip()) < 1:
        return api_error("VALIDATION", "A reason is required when the candidate is not interviewed.")
    invite.outcome = payload.outcome
    invite.outcome_reason = payload.reason if payload.outcome == "not_interviewed" else None
    db.commit()
    return {
        "id": invite.id,
        "jobId": invite.job_id,
        "candidateCode": invite.candidate_code,
        "status": invite.status,
        "sentAt": invite.sent_at.isoformat().replace("+00:00", "Z"),
        "expiresAt": invite.expires_at.isoformat().replace("+00:00", "Z"),
        "outcome": invite.outcome,
        "outcomeReason": invite.outcome_reason,
    }


@app.get("/api/employer/jobs/{job_id}/comparison")
def employer_comparison(
    job_id: PathId,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    job = _owned_employer_job(db, job_id, user)
    candidate_codes = [
        code
        # The simulated comparison covers the made-up demo candidates only.
        for code in db.scalars(
            select(User.candidate_code).where(User.candidate_code.is_not(None), ~User.id.startswith("fb_", autoescape=True))
        ).all()
        if code
    ]
    resume = resume_ranks(db, candidate_codes, job.keywords or [])

    skill_attempts: dict[str, int] = {}
    for candidate_code in candidate_codes:
        student = db.scalar(select(User).where(User.candidate_code == candidate_code))
        if student is None:
            continue
        attempt = db.scalar(
            select(Attempt).where(
                Attempt.user_id == student.id,
                Attempt.role_id == job.role_id,
                Attempt.status == "passed",
            ).order_by(Attempt.number.desc())
        )
        if attempt is not None:
            score = db.scalar(select(Score).where(Score.attempt_id == attempt.id))
            if score is not None:
                skill_attempts[candidate_code] = score.total
    skill_ranked = sorted(skill_attempts, key=lambda code: (-skill_attempts[code], code))
    skill_ranks = {candidate_code: index for index, candidate_code in enumerate(skill_ranked, start=1)}

    rows = []
    for candidate_code in candidate_codes:
        student = db.scalar(select(User).where(User.candidate_code == candidate_code))
        status = "not_shortlisted"
        skill_rank = None
        if student is not None:
            attempts = db.scalars(
                select(Attempt).where(
                    Attempt.user_id == student.id,
                    Attempt.role_id == job.role_id,
                )
            ).all()
            if any(attempt.status == "under_review" for attempt in attempts):
                status = "under_review"
            elif candidate_code in skill_attempts:
                status = "shortlisted"
                skill_rank = skill_ranks[candidate_code]
        rows.append(
            {
                "candidateCode": candidate_code,
                "resumeRank": resume.get(candidate_code),
                "skillRank": skill_rank,
                "status": status,
            }
        )
    rows.sort(key=lambda row: (row["resumeRank"] if row["resumeRank"] is not None else 999999, row["candidateCode"]))
    return {
        "label": "Simulated shortlist, not a hiring decision",
        "formula": "college tier 50, marks 30, resume keywords 20",
        "rows": rows,
    }


def close_expired_level(db: Session, attempt: Attempt, now) -> None:
    if attempt.status != "in_progress" or attempt.current_level is None:
        return
    level = db.scalar(
        select(AttemptLevel).where(
            AttemptLevel.attempt_id == attempt.id,
            AttemptLevel.number == attempt.current_level,
        )
    )
    if level is None or level.ends_at is None:
        return
    if now <= level.ends_at + timedelta(seconds=30):
        return

    question_ids = {question["id"] for question in level.public.get("questions", [])}
    saved_drafts = {
        answer.question_id: answer.value
        for answer in db.scalars(select(Answer).where(Answer.attempt_id == attempt.id)).all()
        if answer.question_id in question_ids and answer.saved_at <= level.ends_at + timedelta(seconds=30)
    }
    system_client_id = f"expired-{attempt.id}-{level.number}"
    completed = db.scalar(
        select(LevelSubmission).where(
            LevelSubmission.attempt_id == attempt.id,
            LevelSubmission.level_number == level.number,
            LevelSubmission.client_id == system_client_id,
        )
    )
    if completed is None:
        db.add(
            LevelSubmission(
                id=f"submit_{uuid.uuid4().hex}",
                attempt_id=attempt.id,
                level_number=level.number,
                client_id=system_client_id,
                answers=saved_drafts,
                submitted_at=now,
            )
        )

    if attempt.current_level < 3:
        attempt.current_level += 1
        next_level = db.scalar(
            select(AttemptLevel).where(
                AttemptLevel.attempt_id == attempt.id,
                AttemptLevel.number == attempt.current_level,
            )
        )
        if next_level is not None:
            next_level.started_at = now
            next_level.ends_at = now + timedelta(minutes=next_level.duration_minutes)
        attempt.ends_at = next_level.ends_at if next_level else None
    else:
        set_attempt_status(attempt, "viva")
        attempt.current_level = None
        attempt.ends_at = None
        enqueue_task(db, "create_viva", {"attemptId": attempt.id}, f"create-viva-{attempt.id}")
    db.commit()


def owned_attempt(db: Session, attempt_id: str, user: User) -> Attempt:
    attempt = db.scalar(select(Attempt).where(Attempt.id == attempt_id).with_for_update())
    if attempt is None or attempt.user_id != user.id:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return attempt


def build_attempt_reply(db: Session, attempt: Attempt) -> dict:
    level = None
    if attempt.status == "in_progress" and attempt.current_level is not None:
        level_row = db.scalar(
            select(AttemptLevel).where(
                AttemptLevel.attempt_id == attempt.id,
                AttemptLevel.number == attempt.current_level,
            )
        )
        if level_row is not None:
            level = level_row.public

    answers = {}
    for answer in db.scalars(select(Answer).where(Answer.attempt_id == attempt.id)).all():
        answers[answer.question_id] = {"value": answer.value, "revision": answer.revision}
    return {
        "id": attempt.id,
        "roleId": attempt.role_id,
        "number": attempt.number,
        "attemptsLeft": attempt.attempts_left,
        "status": attempt.status,
        "lang": attempt.lang,
        "currentLevel": attempt.current_level,
        "serverNow": utc_now().isoformat().replace("+00:00", "Z"),
        "endsAt": attempt.ends_at.isoformat().replace("+00:00", "Z") if attempt.ends_at else None,
        "level": level,
        "answers": answers,
    }


def attempt_reply(db: Session, attempt: Attempt) -> dict:
    close_expired_level(db, attempt, utc_now())
    return build_attempt_reply(db, attempt)


@app.post("/api/attempts")
def create_attempt(payload: AttemptCreateRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    if not payload.consent:
        return api_error("VALIDATION", "Consent is required.")

    db.execute(select(User).where(User.id == user.id).with_for_update())
    unfinished = db.scalar(
        select(Attempt).where(
            Attempt.user_id == user.id,
            Attempt.role_id == payload.roleId,
            Attempt.status.in_(["in_progress", "viva", "scoring"]),
        ).order_by(Attempt.number.desc()).with_for_update()
    )
    if unfinished is not None:
        return attempt_reply(db, unfinished)

    counted = db.scalar(
        select(func.count(Attempt.id)).where(
            Attempt.user_id == user.id,
            Attempt.role_id == payload.roleId,
            Attempt.status != "retest",
        )
    ) or 0
    if counted >= 2:
        return api_error("NO_ATTEMPTS_LEFT", "Two attempts already used.")

    last = db.scalar(
        select(func.max(Attempt.number)).where(
            Attempt.user_id == user.id,
            Attempt.role_id == payload.roleId,
        )
    )
    number = int(last or 0) + 1
    seed = secrets.token_hex(32)
    try:
        response = integrity_post_sync("/integrity/tasks", {
            "roleId": payload.roleId,
            "seed": seed,
            "attemptNumber": number,
        })
    except IntegrityUnavailable:
        return api_error("RUNNER_BUSY", "Integrity service is unavailable.")
    levels = response.get("levels", [])
    if len(levels) != 3:
        return api_error("VALIDATION", "Integrity did not return three levels.")

    attempt_id = f"att_{uuid.uuid4().hex}"
    now = utc_now()
    attempt = Attempt(
        id=attempt_id,
        user_id=user.id,
        role_id=payload.roleId,
        number=number,
        attempts_left=max(0, 2 - counted - 1),
        status="in_progress",
        lang=payload.lang,
        seed=seed,
        levels_private=[level["private"] for level in levels],
        current_level=1,
        server_now=now,
        ends_at=now + timedelta(minutes=levels[0]["minutes"]),
    )
    db.add(attempt)
    db.flush()
    for level in levels:
        public = dict(level["public"])
        public["number"] = level["number"]
        level_row = AttemptLevel(
            id=f"lvl_{uuid.uuid4().hex}",
            attempt_id=attempt.id,
            number=level["number"],
            public=public,
            private=level["private"],
            duration_minutes=level["minutes"],
            started_at=now if level["number"] == 1 else None,
            ends_at=(now + timedelta(minutes=level["minutes"])) if level["number"] == 1 else None,
        )
        db.add(level_row)
    db.commit()
    db.refresh(attempt)
    return attempt_reply(db, attempt)


@app.get("/api/attempts/{attempt_id}")
def get_attempt(attempt_id: PathId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    attempt = owned_attempt(db, attempt_id, user)
    return attempt_reply(db, attempt)


@app.put("/api/attempts/{attempt_id}/draft")
def save_draft(attempt_id: PathId, payload: DraftRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    attempt = owned_attempt(db, attempt_id, user)
    if attempt.status != "in_progress":
        return api_error("WRONG_STATE", "The attempt is not accepting drafts.")
    close_expired_level(db, attempt, utc_now())
    if attempt.status != "in_progress":
        return api_error("WRONG_STATE", "The attempt is not accepting drafts.")
    current_level = db.scalar(
        select(AttemptLevel).where(
            AttemptLevel.attempt_id == attempt.id,
            AttemptLevel.number == attempt.current_level,
        )
    )
    question_ids = {question["id"] for question in current_level.public.get("questions", [])}
    if payload.questionId not in question_ids:
        return api_error("WRONG_STATE", "The question is not in the current level.")
    if current_level.ends_at is not None and utc_now() > current_level.ends_at + timedelta(seconds=30):
        return api_error("WRONG_STATE", "The current level has expired.")
    answer = db.scalar(
        select(Answer).where(
            Answer.attempt_id == attempt.id,
            Answer.question_id == payload.questionId,
        )
    )
    if answer is None:
        answer = Answer(id=f"ans_{uuid.uuid4().hex}", attempt_id=attempt.id, question_id=payload.questionId, value=payload.value, revision=payload.revision)
        db.add(answer)
    elif payload.revision > answer.revision:
        answer.value = payload.value
        answer.revision = payload.revision
        answer.saved_at = utc_now()
    db.commit()
    db.refresh(answer)
    return {"revision": answer.revision}


@app.post("/api/attempts/{attempt_id}/run")
async def run_attempt(attempt_id: PathId, payload: RunRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    attempt = owned_attempt(db, attempt_id, user)
    if attempt.status != "in_progress":
        return api_error("WRONG_STATE", "The attempt is not in a runnable state.")
    close_expired_level(db, attempt, utc_now())
    if attempt.status != "in_progress":
        return api_error("WRONG_STATE", "The attempt is not in a runnable state.")
    level = db.scalar(
        select(AttemptLevel).where(
            AttemptLevel.attempt_id == attempt.id,
            AttemptLevel.number == attempt.current_level,
        )
    )
    if level is None:
        return api_error("WRONG_STATE", "There is no current level.")
    question_ids = [question["id"] for question in level.public.get("questions", [])]
    if payload.questionId not in question_ids:
        return api_error("WRONG_STATE", "The question is not in the current level.")

    now = utc_now()
    if not _allow_run(db, user, now):
        return api_error("RUNNER_BUSY", "Please wait before running again.")

    private = level.private
    try:
        return await integrity_post("/integrity/run", {
            "kind": "level",
            "questionId": payload.questionId,
            "private": private,
            "code": payload.code,
        })
    except IntegrityUnavailable:
        return api_error("RUNNER_BUSY", "Judge0 is slow or unavailable.")


@app.post("/api/attempts/{attempt_id}/levels/{level_number}/submit")
def submit_level(
    attempt_id: PathId,
    level_number: LevelNumberPath,
    payload: LevelSubmitRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"student"})
    attempt = owned_attempt(db, attempt_id, user)
    if attempt.status != "in_progress":
        return api_error("WRONG_STATE", "The attempt is not in progress.")
    if level_number > attempt.current_level:
        return api_error("WRONG_STATE", "Submit the current level first.")

    level = db.scalar(
        select(AttemptLevel).where(
            AttemptLevel.attempt_id == attempt.id,
            AttemptLevel.number == level_number,
        )
    )
    if level is None:
        return api_error("NOT_FOUND", "Level does not exist.")

    now = utc_now()
    deadline = level.ends_at + timedelta(seconds=30) if level.ends_at else now

    if level_number < attempt.current_level:
        prior = db.scalar(
            select(LevelSubmission).where(
                LevelSubmission.attempt_id == attempt.id,
                LevelSubmission.level_number == level_number,
                LevelSubmission.client_id == str(payload.clientId),
            )
        )
        if prior is not None:
            return prior.response or build_attempt_reply(db, attempt)
        late_prior = db.scalar(
            select(LateAnswer).where(
                LateAnswer.attempt_id == attempt.id,
                LateAnswer.level_number == level_number,
                LateAnswer.client_id == str(payload.clientId),
            )
        )
        if late_prior is not None:
            return late_prior.response or build_attempt_reply(db, attempt)
        if now <= deadline:
            return api_error("WRONG_STATE", "This level is already finished.")
        level_question_ids = {question["id"] for question in level.public.get("questions", [])}
        accepted_answers = {
            answer.question_id: answer.value
            for answer in db.scalars(select(Answer).where(Answer.attempt_id == attempt.id)).all()
            if answer.question_id in level_question_ids and answer.saved_at <= deadline
        }
        late_answer = LateAnswer(
            id=f"late_{uuid.uuid4().hex}",
            attempt_id=attempt.id,
            level_number=level_number,
            client_id=str(payload.clientId),
            accepted_answers=accepted_answers,
            answers=payload.answers,
            submitted_at=now,
        )
        db.add(late_answer)
        reply = build_attempt_reply(db, attempt)
        late_answer.response = reply
        db.commit()
        return reply

    existing = db.scalar(
        select(LevelSubmission).where(
            LevelSubmission.attempt_id == attempt.id,
            LevelSubmission.level_number == level_number,
            LevelSubmission.client_id == str(payload.clientId),
        )
    )
    if existing is not None:
        return existing.response or build_attempt_reply(db, attempt)

    if level.ends_at is not None and now > deadline:
        close_expired_level(db, attempt, now)
        level_question_ids = {question["id"] for question in level.public.get("questions", [])}
        accepted_answers = {
            answer.question_id: answer.value
            for answer in db.scalars(select(Answer).where(Answer.attempt_id == attempt.id)).all()
            if answer.question_id in level_question_ids and answer.saved_at <= deadline
        }
        late_answer = LateAnswer(
            id=f"late_{uuid.uuid4().hex}",
            attempt_id=attempt.id,
            level_number=level_number,
            client_id=str(payload.clientId),
            accepted_answers=accepted_answers,
            answers=payload.answers,
            submitted_at=now,
        )
        db.add(late_answer)
        reply = build_attempt_reply(db, attempt)
        late_answer.response = reply
        db.commit()
        return reply

    existing = db.scalar(
        select(LevelSubmission).where(
            LevelSubmission.attempt_id == attempt.id,
            LevelSubmission.level_number == level_number,
            LevelSubmission.client_id == str(payload.clientId),
        )
    )
    if existing is not None:
        return existing.response or build_attempt_reply(db, attempt)

    question_ids = {question["id"] for question in level.public.get("questions", [])}
    if set(payload.answers) - question_ids:
        return api_error("WRONG_STATE", "Answers include a question outside this level.")
    submission = LevelSubmission(
        id=f"submit_{uuid.uuid4().hex}",
        attempt_id=attempt.id,
        level_number=level_number,
        client_id=str(payload.clientId),
        answers=payload.answers,
        submitted_at=now,
    )
    db.add(submission)
    for question_id, value in payload.answers.items():
        answer = db.scalar(
            select(Answer).where(
                Answer.attempt_id == attempt.id,
                Answer.question_id == question_id,
            )
        )
        if answer is None:
            db.add(Answer(id=f"ans_{uuid.uuid4().hex}", attempt_id=attempt.id, question_id=question_id, value=value, revision=1))
        else:
            answer.value = value
            answer.revision += 1

    if level_number < 3:
        attempt.current_level = level_number + 1
        next_level = db.scalar(
            select(AttemptLevel).where(
                AttemptLevel.attempt_id == attempt.id,
                AttemptLevel.number == attempt.current_level,
            )
        )
        if next_level is not None:
            next_level.started_at = now
            next_level.ends_at = now + timedelta(minutes=next_level.duration_minutes)
        attempt.ends_at = next_level.ends_at if next_level else None
    else:
        set_attempt_status(attempt, "viva")
        attempt.current_level = None
        attempt.ends_at = None
        enqueue_task(db, "create_viva", {"attemptId": attempt.id}, f"create-viva-{attempt.id}")
    db.commit()
    db.refresh(attempt)
    reply = build_attempt_reply(db, attempt)
    submission.response = reply
    db.commit()
    return reply

def create_viva_task(attempt_id: str) -> None:
    with SessionLocal() as db:
        attempt = db.scalar(select(Attempt).where(Attempt.id == attempt_id).with_for_update())
        if attempt is None or attempt.status != "viva":
            return
        existing = db.scalar(select(Viva).where(Viva.attempt_id == attempt_id))
        if existing is not None and existing.status != "preparing":
            return

        level_rows = db.scalars(
            select(AttemptLevel).where(AttemptLevel.attempt_id == attempt_id).order_by(AttemptLevel.number)
        ).all()
        levels = [
            {
                "number": row.number,
                "minutes": row.duration_minutes,
                "public": row.public,
                "private": row.private,
            }
            for row in level_rows
        ]
        answers = {
            answer.question_id: answer.value
            for answer in db.scalars(select(Answer).where(Answer.attempt_id == attempt_id)).all()
        }
        response = integrity_post_sync("/integrity/viva", {"levels": levels, "answers": answers})
        questions = response.get("questions")
        change = response.get("change")
        private = response.get("private")
        if not isinstance(questions, list) or not isinstance(change, dict) or not isinstance(private, dict):
            raise ValueError("Integrity returned an invalid viva preparation response.")

        level_three = next((row for row in level_rows if row.number == 3), None)
        if level_three is None:
            raise ValueError("Attempt has no level-three task.")
        level_three_questions = level_three.public.get("questions", [])
        change_question = next(
            (question for question in level_three_questions if question["id"] == change.get("questionId")),
            None,
        )
        if change_question is None and level_three_questions:
            change_question = level_three_questions[0]
        if change_question is None:
            raise ValueError("Level three has no question for the viva change task.")
        change["questionId"] = change_question["id"]
        change["startingCode"] = answers.get(change_question["id"], "")
        change["type"] = change_question["type"]
        normalized_questions = []
        for question in questions:
            if (
                not isinstance(question, dict)
                or not {"id", "text", "seconds"} <= question.keys()
                or type(question["seconds"]) is not int
                or question["seconds"] < 1
            ):
                raise ValueError("Integrity returned an invalid viva question.")
            normalized_questions.append({**question, "answered": False})
        if not normalized_questions:
            raise ValueError("Integrity returned no viva questions.")

        if existing is None:
            existing = Viva(
                id=f"viva_{uuid.uuid4().hex}",
                attempt_id=attempt_id,
                status="questions",
                questions=normalized_questions,
                change=change,
                private=private,
                realtime_token_count=0,
            )
            db.add(existing)
        else:
            existing.status = "questions"
            existing.questions = normalized_questions
            existing.change = change
            existing.private = private
        db.commit()


def _schedule_evaluation(db: Session, attempt: Attempt, viva: Viva | None) -> None:
    if attempt.status == "viva":
        set_attempt_status(attempt, "scoring")
    if viva is not None:
        viva.status = "done"
    enqueue_task(db, "evaluate", {"attemptId": attempt.id}, f"evaluate-{attempt.id}")


def _advance_viva_timeout(db: Session, attempt: Attempt, viva: Viva | None, now) -> None:
    if (
        attempt.status == "viva"
        and viva is not None
        and viva.ends_at is not None
        and now >= viva.ends_at
    ):
        _schedule_evaluation(db, attempt, viva)
        db.commit()
        return
    if attempt.status == "viva" and viva is not None and viva.status == "questions" and viva.started_at:
        answered_ids = set(
            db.scalars(select(VivaAnswer.question_id).where(VivaAnswer.viva_id == viva.id)).all()
        )
        questions = viva.questions or []
        question_window_seconds = sum(question["seconds"] for question in questions)
        question_deadline = viva.started_at + timedelta(seconds=question_window_seconds)
        if len(answered_ids) == len(questions) or now >= question_deadline:
            viva.status = "change"
            db.commit()


def _viva_reply(db: Session, viva: Viva | None) -> dict:
    if viva is None or viva.status == "preparing":
        return {"status": "preparing", "endsAt": None, "questions": [], "change": None}
    answer_ids = set()
    if viva.status in {"questions", "change", "done"}:
        answer_ids = set(
            db.scalars(select(VivaAnswer.question_id).where(VivaAnswer.viva_id == viva.id)).all()
        )
    questions = [
        {**question, "answered": question["id"] in answer_ids}
        for question in (viva.questions or [])
    ]
    return {
        "status": viva.status,
        "endsAt": viva.ends_at.isoformat().replace("+00:00", "Z") if viva.ends_at else None,
        "questions": questions,
        "change": viva.change if viva.status == "change" else None,
    }


def close_expired_task(attempt_id: str) -> None:
    with SessionLocal() as db:
        attempt = db.scalar(select(Attempt).where(Attempt.id == attempt_id).with_for_update())
        if attempt is not None:
            close_expired_level(db, attempt, utc_now())


@app.get("/api/attempts/{attempt_id}/viva")
def get_viva(attempt_id: PathId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    attempt = owned_attempt(db, attempt_id, user)
    viva = db.scalar(select(Viva).where(Viva.attempt_id == attempt_id).with_for_update())
    if attempt.status != "viva" and (viva is None or viva.status != "done"):
        return api_error("WRONG_STATE", "The attempt is not in the viva.")

    if viva is not None and viva.status == "questions" and viva.ends_at is None:
        now = utc_now()
        viva.started_at = now
        viva.ends_at = now + timedelta(minutes=8)
        attempt.ends_at = viva.ends_at
        db.commit()
    _advance_viva_timeout(db, attempt, viva, utc_now())
    db.refresh(attempt)
    if viva is not None:
        db.refresh(viva)
    return _viva_reply(db, viva)


@app.post("/api/attempts/{attempt_id}/viva/answers")
def save_viva_answer(
    attempt_id: PathId,
    payload: VivaAnswerRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"student"})
    attempt = owned_attempt(db, attempt_id, user)
    viva = db.scalar(select(Viva).where(Viva.attempt_id == attempt_id).with_for_update())
    existing_client = None
    if viva is not None:
        existing_client = db.scalar(
            select(VivaAnswer).where(
                VivaAnswer.viva_id == viva.id,
                VivaAnswer.client_id == str(payload.clientId),
            )
        )
    _advance_viva_timeout(db, attempt, viva, utc_now())
    if existing_client is not None:
        return _viva_reply(db, viva)
    if attempt.status != "viva" or viva is None or viva.status != "questions":
        return api_error("WRONG_STATE", "Viva questions are not accepting answers.")
    if viva.started_at is None:
        return api_error("WRONG_STATE", "The viva timer has not started.")

    viva_questions = viva.questions or []
    questions = {question["id"] for question in viva_questions}
    if payload.questionId not in questions:
        return api_error("WRONG_STATE", "The question is not in this viva.")
    question_deadline = viva.started_at
    for question in viva_questions:
        question_deadline += timedelta(seconds=question["seconds"])
        if question["id"] == payload.questionId:
            break
    if utc_now() > question_deadline:
        return api_error("WRONG_STATE", "The question's answer time has ended.")
    already_answered = db.scalar(
        select(VivaAnswer).where(
            VivaAnswer.viva_id == viva.id,
            VivaAnswer.question_id == payload.questionId,
        )
    )
    if already_answered is None:
        db.add(
            VivaAnswer(
                id=f"vans_{uuid.uuid4().hex}",
                viva_id=viva.id,
                client_id=str(payload.clientId),
                question_id=payload.questionId,
                text=payload.text,
                mode=payload.mode,
            )
        )
    db.flush()
    answered_count = db.scalar(
        select(func.count(VivaAnswer.id)).where(VivaAnswer.viva_id == viva.id)
    ) or 0
    if answered_count == len(viva_questions):
        viva.status = "change"
    db.commit()
    db.refresh(viva)
    return _viva_reply(db, viva)


def _viva_change_state(db: Session, attempt: Attempt, viva: Viva | None) -> tuple[str | None, dict | None]:
    if viva is None or viva.change is None or viva.private is None:
        return None, None
    return viva.change.get("questionId"), viva.private


@app.post("/api/attempts/{attempt_id}/viva/run")
async def run_viva_change(
    attempt_id: PathId,
    payload: VivaRunRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"student"})
    attempt = owned_attempt(db, attempt_id, user)
    viva = db.scalar(select(Viva).where(Viva.attempt_id == attempt_id).with_for_update())
    _advance_viva_timeout(db, attempt, viva, utc_now())
    if attempt.status != "viva" or viva is None or viva.status != "change":
        return api_error("WRONG_STATE", "The viva change task is not runnable.")
    question_id, private = _viva_change_state(db, attempt, viva)
    if question_id is None or private is None:
        return api_error("WRONG_STATE", "The viva change task is unavailable.")

    now = utc_now()
    if not _allow_run(db, user, now):
        return api_error("RUNNER_BUSY", "Please wait before running again.")
    try:
        return await integrity_post(
            "/integrity/run",
            {"kind": "change", "questionId": question_id, "private": private, "code": payload.code},
        )
    except IntegrityUnavailable:
        return api_error("RUNNER_BUSY", "Judge0 is slow or unavailable.")


@app.post("/api/attempts/{attempt_id}/viva/change")
def submit_viva_change(
    attempt_id: PathId,
    payload: VivaChangeRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"student"})
    attempt = owned_attempt(db, attempt_id, user)
    viva = db.scalar(select(Viva).where(Viva.attempt_id == attempt_id).with_for_update())
    if viva is not None and viva.change_client_id == str(payload.clientId) and viva.change_response:
        return viva.change_response
    _advance_viva_timeout(db, attempt, viva, utc_now())
    if attempt.status != "viva" or viva is None or viva.status != "change":
        return api_error("WRONG_STATE", "The viva change task is not accepting a submission.")
    viva.change_client_id = str(payload.clientId)
    viva.change_code = payload.code
    _schedule_evaluation(db, attempt, viva)
    db.flush()
    reply = build_attempt_reply(db, attempt)
    viva.change_response = reply
    db.commit()
    return reply


@app.post("/api/attempts/{attempt_id}/viva/realtime-token")
def viva_realtime_token(
    attempt_id: PathId,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"student"})
    attempt = owned_attempt(db, attempt_id, user)
    viva = db.scalar(select(Viva).where(Viva.attempt_id == attempt_id).with_for_update())
    _advance_viva_timeout(db, attempt, viva, utc_now())
    if attempt.status != "viva" or viva is None or viva.status not in {"questions", "change"}:
        return api_error("WRONG_STATE", "Realtime tokens are available only during the viva.")
    if viva.realtime_token_count >= 5:
        return api_error("WRONG_STATE", "The realtime token limit has been reached.")
    viva.realtime_token_count += 1
    db.commit()
    try:
        return integrity_post_sync(
            "/integrity/realtime-token",
            {
                "attemptId": attempt.id,
                "lang": attempt.lang,
                "questions": viva.questions or [],
            },
        )
    except IntegrityUnavailable:
        return api_error("RUNNER_BUSY", "Realtime service is unavailable.")


@app.get("/api/attempts/{attempt_id}/result")
def get_result(attempt_id: PathId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    attempt = owned_attempt(db, attempt_id, user)
    if attempt.status == "viva":
        viva = db.scalar(select(Viva).where(Viva.attempt_id == attempt.id).with_for_update())
        _advance_viva_timeout(db, attempt, viva, utc_now())
    if attempt.status in {"scoring", "under_review"}:
        return {
            "attemptId": attempt.id,
            "status": attempt.status,
            "total": None,
            "passMark": 60,
            "breakdown": [],
            "feedback": [],
            "attemptsLeft": attempt.attempts_left,
        }
    score = db.scalar(select(Score).where(Score.attempt_id == attempt.id))
    if score is None:
        return api_error("WRONG_STATE", "The result is not available.")
    return {
        "attemptId": attempt.id,
        "status": attempt.status,
        "total": score.total,
        "passMark": 60,
        "breakdown": score.breakdown,
        "feedback": score.feedback,
        "attemptsLeft": attempt.attempts_left,
    }


def evaluate_attempt_task(attempt_id: str) -> None:
    with SessionLocal() as db:
        attempt = db.scalar(select(Attempt).where(Attempt.id == attempt_id).with_for_update())
        if attempt is None:
            return
        existing_score = db.scalar(select(Score).where(Score.attempt_id == attempt_id))
        if existing_score is not None:
            return
        viva = db.scalar(select(Viva).where(Viva.attempt_id == attempt_id).with_for_update())
        if attempt.status == "viva" and attempt.ends_at is not None and utc_now() >= attempt.ends_at:
            _schedule_evaluation(db, attempt, viva)
            db.commit()
            attempt = db.scalar(select(Attempt).where(Attempt.id == attempt_id).with_for_update())
            if attempt is None:
                return
            existing_score = db.scalar(select(Score).where(Score.attempt_id == attempt_id))
            if existing_score is not None:
                return
            viva = db.scalar(select(Viva).where(Viva.attempt_id == attempt_id).with_for_update())
        if attempt.status != "scoring":
            return

        level_rows = db.scalars(
            select(AttemptLevel).where(AttemptLevel.attempt_id == attempt_id).order_by(AttemptLevel.number)
        ).all()
        levels = [
            {
                "number": row.number,
                "minutes": row.duration_minutes,
                "public": row.public,
                "private": row.private,
            }
            for row in level_rows
        ]
        answers = {
            answer.question_id: answer.value
            for answer in db.scalars(select(Answer).where(Answer.attempt_id == attempt_id)).all()
        }
        viva_answers = []
        if viva is not None:
            answer_rows = db.scalars(select(VivaAnswer).where(VivaAnswer.viva_id == viva.id)).all()
            answer_by_question = {answer.question_id: answer for answer in answer_rows}
            for question in (viva.questions or []):
                answer = answer_by_question.get(question["id"])
                if answer is not None:
                    viva_answers.append(
                        {"questionId": answer.question_id, "text": answer.text, "mode": answer.mode}
                    )
        event_rows = db.scalars(
            select(Event).where(Event.attempt_id == attempt_id).order_by(Event.received_at, Event.id)
        ).all()
        events = [
            {
                "clientId": str(event.client_id),
                "type": event.type,
                "at": event.phone_at.isoformat(),
                "receivedAt": event.received_at.isoformat(),
                "level": event.level,
                "details": event.details,
                "snapshotId": event.snapshot_id,
            }
            for event in event_rows
        ]
        submission_rows = db.scalars(
            select(LevelSubmission)
            .where(LevelSubmission.attempt_id == attempt_id)
            .order_by(LevelSubmission.submitted_at, LevelSubmission.id)
        ).all()
        submitted_by_level = {}
        for submission in submission_rows:
            submitted_by_level.setdefault(submission.level_number, submission)
        timings = [
            {
                "level": row.number,
                "startedAt": row.started_at.isoformat() if row.started_at else None,
                "submittedAt": (
                    submitted_by_level[row.number].submitted_at.isoformat()
                    if row.number in submitted_by_level
                    else None
                ),
            }
            for row in level_rows
        ]
        response = integrity_post_sync(
            "/integrity/evaluate",
            {
                "levels": levels,
                "answers": answers,
                "viva": {
                    "private": viva.private if viva is not None and viva.private is not None else {},
                    "answers": viva_answers,
                    "changeCode": viva.change_code if viva is not None and viva.change_code is not None else "",
                },
                "events": events,
                "timings": timings,
            },
        )
        total = response.get("total")
        breakdown = response.get("breakdown")
        question_scores = response.get("questionScores")
        feedback = response.get("feedback")
        reason = response.get("reason")
        flags = response.get("flags")
        if (
            type(total) is not int
            or not isinstance(breakdown, list)
            or not isinstance(question_scores, list)
            or not isinstance(feedback, list)
            or not isinstance(reason, dict)
            or not isinstance(flags, list)
            or type(response.get("changePassed")) is not bool
            or type(response.get("needsReview")) is not bool
        ):
            raise ValueError("Integrity returned an invalid evaluation response.")

        db.add(
            Score(
                id=f"score_{uuid.uuid4().hex}",
                attempt_id=attempt_id,
                total=total,
                breakdown=breakdown,
                question_scores=question_scores,
                feedback=feedback,
                reason=reason,
                change_passed=response["changePassed"],
            )
        )
        for flag in flags:
            db.add(
                Flag(
                    id=f"flag_{uuid.uuid4().hex}",
                    attempt_id=attempt_id,
                    code=flag["code"],
                    severity=flag["severity"],
                    reason=flag["reason"],
                    evidence=flag["evidence"],
                )
            )
        if response["needsReview"]:
            set_attempt_status(attempt, "under_review")
            db.add(
                Review(
                    id=f"review_{uuid.uuid4().hex}",
                    attempt_id=attempt_id,
                    status="pending",
                    created_at=utc_now(),
                )
            )
        else:
            set_attempt_status(attempt, "passed" if total >= 60 else "failed")
        db.commit()


@app.post("/api/attempts/{attempt_id}/events")
def intake_events(
    attempt_id: PathId,
    payload: EventBatchRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"student"})
    attempt = owned_attempt(db, attempt_id, user)
    if attempt.status not in {"in_progress", "viva"}:
        return api_error("WRONG_STATE", "The attempt is not accepting events.")
    now = utc_now()
    unique_events = {}
    for event in payload.events:
        unique_events.setdefault(event.clientId, event)
    rows = [
        {
            "id": uuid.uuid4(),
            "attempt_id": attempt_id,
            "client_id": event.clientId,
            "type": event.type,
            "phone_at": event.at,
            "received_at": now,
            "level": event.level,
            "details": event.details,
        }
        for event in unique_events.values()
    ]
    if rows:
        db.execute(
            pg_insert(Event)
            .values(rows)
            .on_conflict_do_nothing(constraint="uq_event_attempt_client")
        )
        db.commit()
    return {"accepted": [str(event.clientId) for event in payload.events]}


def _sanitize_jpeg(content: bytes) -> bytes:
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(content)) as image:
                if image.format != "JPEG":
                    raise ValueError("Only JPEG snapshots are accepted.")
                image.load()
                cleaned = image.convert("RGB")
                output = io.BytesIO()
                cleaned.save(output, format="JPEG", quality=90, optimize=True)
                return output.getvalue()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise ValueError("The uploaded file is not a valid JPEG image.") from exc
    except Image.DecompressionBombWarning as exc:
        raise ValueError("The uploaded image dimensions are too large.") from exc


@app.post("/api/attempts/{attempt_id}/events/{client_id}/snapshot")
async def upload_snapshot(
    attempt_id: PathId,
    client_id: uuid.UUID,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"student"})
    owned_attempt(db, attempt_id, user)
    event = db.scalar(
        select(Event).where(
            Event.attempt_id == attempt_id,
            Event.client_id == client_id,
        ).with_for_update()
    )
    if event is None:
        return api_error("NOT_FOUND", "The event does not exist.")
    existing_count = db.scalar(
        select(func.count(Snapshot.id)).where(Snapshot.attempt_id == attempt_id)
    ) or 0
    if event.snapshot_id is None and existing_count >= 20:
        return api_error("WRONG_STATE", "The snapshot limit has been reached.")

    content = await file.read(100 * 1024 + 1)
    if len(content) > 100 * 1024:
        return api_error("VALIDATION", "Snapshot files must not exceed 100 KB.")
    try:
        sanitized = _sanitize_jpeg(content)
    except ValueError as exc:
        return api_error("VALIDATION", str(exc))
    if event.snapshot_id is not None:
        return {"snapshotId": event.snapshot_id}

    snapshot_id = f"snap_{uuid.uuid4().hex}"
    db.add(Snapshot(id=snapshot_id, attempt_id=attempt_id, content=sanitized))
    event.snapshot_id = snapshot_id
    db.commit()
    return {"snapshotId": snapshot_id}


def _review_detail(db: Session, review: Review) -> dict:
    attempt = db.get(Attempt, review.attempt_id)
    if attempt is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")

    flags = db.scalars(
        select(Flag).where(Flag.attempt_id == attempt.id).order_by(Flag.id)
    ).all()
    events = db.scalars(
        select(Event)
        .where(Event.attempt_id == attempt.id)
        .order_by(Event.received_at, Event.id)
    ).all()
    score = db.scalar(select(Score).where(Score.attempt_id == attempt.id))
    question_scores = {
        item.get("questionId"): item
        for item in (score.question_scores if score is not None else [])
        if isinstance(item, dict)
    }
    levels = {
        level.number: level
        for level in db.scalars(
            select(AttemptLevel)
            .where(AttemptLevel.attempt_id == attempt.id)
            .order_by(AttemptLevel.number)
        ).all()
    }
    questions = {
        question["id"]: question
        for level in levels.values()
        for question in level.public.get("questions", [])
    }

    work = []
    submissions = db.scalars(
        select(LevelSubmission)
        .where(LevelSubmission.attempt_id == attempt.id)
        .order_by(LevelSubmission.submitted_at, LevelSubmission.id)
    ).all()
    for submission in submissions:
        for question_id, code in submission.answers.items():
            question = questions.get(question_id, {})
            question_score = question_scores.get(question_id, {})
            prompt = question.get("prompt", {"en": "", "hi": ""})
            work.append(
                {
                    "level": submission.level_number,
                    "questionId": question_id,
                    "prompt": prompt,
                    "code": code,
                    "score": question_score.get("score", 0),
                    "max": question_score.get("max", question.get("points", 0)),
                    "late": False,
                    "submittedAt": submission.submitted_at.isoformat().replace("+00:00", "Z"),
                }
            )

    late_answers = db.scalars(
        select(LateAnswer)
        .where(LateAnswer.attempt_id == attempt.id)
        .order_by(LateAnswer.submitted_at, LateAnswer.id)
    ).all()
    for late_answer in late_answers:
        for question_id, code in late_answer.answers.items():
            question = questions.get(question_id, {})
            question_score = question_scores.get(question_id, {})
            prompt = question.get("prompt", {"en": "", "hi": ""})
            work.append(
                {
                    "level": late_answer.level_number,
                    "questionId": question_id,
                    "prompt": prompt,
                    "code": code,
                    "score": question_score.get("score", 0),
                    "max": question_score.get("max", question.get("points", 0)),
                    "late": True,
                    "submittedAt": late_answer.submitted_at.isoformat().replace("+00:00", "Z"),
                }
            )

    viva = db.scalar(select(Viva).where(Viva.attempt_id == attempt.id))
    viva_detail = None
    if viva is not None:
        answer_by_question = {
            answer.question_id: answer
            for answer in db.scalars(
                select(VivaAnswer).where(VivaAnswer.viva_id == viva.id)
            ).all()
        }
        viva_questions = []
        for question in viva.questions or []:
            answer = answer_by_question.get(question["id"])
            viva_questions.append(
                {
                    "id": question["id"],
                    "text": question.get("text", {"en": "", "hi": ""}),
                    "seconds": question.get("seconds"),
                    "answered": answer is not None,
                    "answer": answer.text if answer is not None else None,
                    "mode": answer.mode if answer is not None else None,
                }
            )
        viva_detail = {
            "status": viva.status,
            "questions": viva_questions,
            "change": viva.change,
            "changeCode": viva.change_code,
            "changePassed": score.change_passed if score is not None else None,
        }

    decisions = db.scalars(
        select(ReviewDecision)
        .where(ReviewDecision.review_id == review.id)
        .order_by(ReviewDecision.at, ReviewDecision.id)
    ).all()
    return {
        "id": review.id,
        "candidateCode": db.get(User, attempt.user_id).candidate_code,
        "status": review.status,
        "flags": [
            {
                "code": flag.code,
                "severity": flag.severity,
                "reason": flag.reason,
                "evidence": flag.evidence,
            }
            for flag in flags
        ],
        "events": [
            {
                "clientId": str(event.client_id),
                "type": event.type,
                "at": event.phone_at.isoformat().replace("+00:00", "Z"),
                "level": event.level,
                "details": event.details,
                "snapshotId": event.snapshot_id,
            }
            for event in events
        ],
        "work": work,
        "viva": viva_detail,
        "decisions": [
            {
                "decision": decision.decision,
                "reason": decision.reason,
                "reviewerId": decision.reviewer_id,
                "at": decision.at.isoformat().replace("+00:00", "Z"),
            }
            for decision in decisions
        ],
    }


@app.get("/api/reviews")
def list_reviews(
    status: Literal["pending"] | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"reviewer"})
    flag_count = (
        select(func.count(Flag.id))
        .where(Flag.attempt_id == Review.attempt_id)
        .scalar_subquery()
    )
    query = (
        select(Review, Attempt, User, flag_count)
        .join(Attempt, Attempt.id == Review.attempt_id)
        .join(User, User.id == Attempt.user_id)
        .order_by(Review.created_at, Review.id)
    )
    if status is not None:
        query = query.where(Review.status == status)

    return [
        {
            "id": review.id,
            "candidateCode": candidate.candidate_code,
            "roleId": attempt.role_id,
            "createdAt": review.created_at.isoformat().replace("+00:00", "Z"),
            "flagCount": count,
            "status": review.status,
        }
        for review, attempt, candidate, count in db.execute(query).all()
    ]


@app.get("/api/reviews/{review_id}")
def get_review(
    review_id: PathId,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"reviewer"})
    review = db.get(Review, review_id)
    if review is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return _review_detail(db, review)


@app.get("/api/reviews/{review_id}/snapshots/{snapshot_id}")
def get_review_snapshot(
    review_id: PathId,
    snapshot_id: PathId,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"reviewer"})
    snapshot = db.scalar(
        select(Snapshot)
        .join(Review, Review.attempt_id == Snapshot.attempt_id)
        .where(Review.id == review_id, Snapshot.id == snapshot_id)
    )
    if snapshot is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return Response(
        content=snapshot.content,
        media_type="image/jpeg",
        headers={
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "Pragma": "no-cache",
            "Expires": "0",
        },
    )


@app.post("/api/reviews/{review_id}/decision")
def decide_review(
    review_id: PathId,
    payload: ReviewDecisionRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_type(user, {"reviewer"})
    review = db.scalar(
        select(Review).where(Review.id == review_id).with_for_update()
    )
    if review is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    attempt = db.scalar(
        select(Attempt).where(Attempt.id == review.attempt_id).with_for_update()
    )
    if attempt is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    if review.status != "pending" or attempt.status != "under_review":
        return api_error("WRONG_STATE", "This review has already been decided.")

    score = db.scalar(select(Score).where(Score.attempt_id == attempt.id))
    if payload.decision == "clear" and score is None:
        return api_error("WRONG_STATE", "The attempt score is not available.")
    old_status = attempt.status
    new_status = set_review_decision_status(
        attempt,
        payload.decision,
        score.total if score is not None else None,
    )
    review.status = {
        "clear": "cleared",
        "reject": "rejected",
        "retest": "retest",
    }[payload.decision]
    db.add(
        ReviewDecision(
            id=f"decision_{uuid.uuid4().hex}",
            review_id=review.id,
            reviewer_id=user.id,
            decision=payload.decision,
            reason=payload.reason,
            old_status=old_status,
            new_status=new_status,
            at=utc_now(),
        )
    )
    db.commit()
    return _review_detail(db, review)
