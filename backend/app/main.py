import asyncio
import io
import logging
import warnings
from contextlib import asynccontextmanager
from datetime import timedelta
import secrets
import uuid

from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from PIL import Image, UnidentifiedImageError

from sqlalchemy import select, func
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.auth import create_token, get_current_user
from app.config import get_settings
from app.db import SessionLocal, get_db
from app.errors import api_error, validation_handler
from app.integrity_client import IntegrityUnavailable, integrity_post, integrity_post_sync
from app.models import (
    Answer,
    Attempt,
    AttemptLevel,
    Event,
    Flag,
    Job,
    LateAnswer,
    LevelSubmission,
    Lesson,
    Review,
    Role,
    RunThrottle,
    Score,
    Snapshot,
    User,
    Viva,
    VivaAnswer,
)
from app.permissions import require_type
from app.schemas import (
    AttemptCreateRequest,
    DemoLoginRequest,
    DraftRequest,
    EventBatchRequest,
    LevelSubmitRequest,
    PracticeRunRequest,
    RunRequest,
    VivaAnswerRequest,
    VivaChangeRequest,
    VivaRunRequest,
)
from app.clock import utc_now
from app.status import set_attempt_status
from app.task_queue import enqueue_task, process_one_task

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
        await asyncio.to_thread(process_one_task)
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


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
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


@app.get("/health")
def health(db: Session = Depends(get_db)):
    try:
        db.execute(select(1))
        return {"status": "ok", "database": "ok", "worker": "unknown", "integrity": "unknown"}
    except Exception:
        return JSONResponse(status_code=503, content={"error": {"code": "VALIDATION", "message": "Database unavailable."}})


@app.post("/api/auth/demo-login")
def demo_login(payload: DemoLoginRequest, db: Session = Depends(get_db)):
    user = db.get(User, payload.userId)
    if user is None:
        return api_error("UNAUTHENTICATED", "This user is not a seeded demo user.")
    return {
        "token": create_token(user),
        "user": {"id": user.id, "type": user.type, "candidateCode": user.candidate_code},
    }


@app.get("/api/roles")
def roles(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student", "employer", "reviewer"})
    rows = db.scalars(select(Role).order_by(Role.id)).all()
    return [
        {"id": row.id, "name": row.name, "active": row.active, "attemptsLeft": 2 if user.type == "student" else 0}
        for row in rows
    ]


@app.get("/api/lessons")
def lessons(roleId: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.scalars(select(Lesson).where(Lesson.role_id == roleId).order_by(Lesson.id)).all()
    return [
        {"id": row.id, "title": row.title, "body": row.body, "practice": row.practice}
        for row in rows
    ]


@app.post("/api/practice/{practice_id}/run")
async def practice_run(practice_id: str, payload: PracticeRunRequest, user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    try:
        return await integrity_post("/integrity/practice-run", {"practiceId": practice_id, "code": payload.code})
    except IntegrityUnavailable:
        return api_error("RUNNER_BUSY", "Judge0 is slow or unavailable.")


@app.get("/api/jobs")
def jobs(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.scalars(select(Job).order_by(Job.id)).all()
    return [
        {"id": row.id, "title": row.title, "company": row.company, "roleId": row.role_id, "canApply": False, "applied": False}
        for row in rows
    ]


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
def get_attempt(attempt_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    attempt = owned_attempt(db, attempt_id, user)
    return attempt_reply(db, attempt)


@app.put("/api/attempts/{attempt_id}/draft")
def save_draft(attempt_id: str, payload: DraftRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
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
async def run_attempt(attempt_id: str, payload: RunRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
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
    throttle = db.scalar(select(RunThrottle).where(RunThrottle.user_id == user.id))
    if throttle is not None and now - throttle.last_run_at < timedelta(seconds=3):
        return api_error("RUNNER_BUSY", "Please wait before running again.")
    if throttle is None:
        db.add(RunThrottle(id=f"throttle_{uuid.uuid4().hex}", user_id=user.id, last_run_at=now))
    else:
        throttle.last_run_at = now
    db.commit()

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
    attempt_id: str,
    level_number: int,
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
def get_viva(attempt_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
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
    attempt_id: str,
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
    attempt_id: str,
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
    throttle = db.scalar(select(RunThrottle).where(RunThrottle.user_id == user.id).with_for_update())
    if throttle is not None and now - throttle.last_run_at < timedelta(seconds=3):
        return api_error("RUNNER_BUSY", "Please wait before running again.")
    if throttle is None:
        db.add(RunThrottle(id=f"throttle_{uuid.uuid4().hex}", user_id=user.id, last_run_at=now))
    else:
        throttle.last_run_at = now
    db.commit()
    try:
        return await integrity_post(
            "/integrity/run",
            {"kind": "change", "questionId": question_id, "private": private, "code": payload.code},
        )
    except IntegrityUnavailable:
        return api_error("RUNNER_BUSY", "Judge0 is slow or unavailable.")


@app.post("/api/attempts/{attempt_id}/viva/change")
def submit_viva_change(
    attempt_id: str,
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
    attempt_id: str,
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
def get_result(attempt_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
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
    attempt_id: str,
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
    attempt_id: str,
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
