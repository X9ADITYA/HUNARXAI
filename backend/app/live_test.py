"""The live code test: the server issues it, marks it and keeps the recording.

The integrity service knows the answers; this module keeps time and storage.
"""
import uuid
from pathlib import Path
from typing import Annotated, Any, Literal

from fastapi import APIRouter, BackgroundTasks, Body, Depends, HTTPException, Request
from fastapi import Path as PathParameter
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
import base64

from app.auth import get_current_user
from app.clock import utc_now
from app.config import get_settings
from app.db import SessionLocal, get_db
from app.errors import api_error
from app.integrity_client import IntegrityUnavailable, integrity_post_sync
from app.models import LiveTest, User
from app.permissions import require_type

router = APIRouter(prefix="/api/live-tests")

MAX_OPENS = 4  # the instruction and three repeats
GRACE_SECONDS = 5  # for the network
MAX_PAUSE_SECONDS = 240  # voice questions pause the timer in the browser; one answer can take half a minute
MAX_EVENTS = 12_000  # twenty minutes of mouse positions, ten a second
REPLAY_ONLY = {"pointer", "select", "pick", "typed"}  # log entries for the admin's replay, not for the automatic check
MAX_CHUNKS = 720  # one hour of five-second pieces
MAX_RECORDING_BYTES = 100 * 1024 * 1024
MAX_VOICE_TOKENS = 6
MAX_HEARS = 12  # sentences written down for the microphone check
MAX_ORAL_BYTES = 950_000  # 25 seconds and a little more
ORAL_GRACE_SECONDS = 300  # a sent answer cannot grow; this is only for sending it again on a bad network
MAX_SENTENCE_BYTES = 500_000  # about fifteen seconds

TestId = Annotated[str, PathParameter(pattern=r"^live_[0-9a-f]{32}$")]
StepId = Annotated[str, PathParameter(min_length=1, max_length=40)]
Sequence = Annotated[int, PathParameter(ge=0, lt=MAX_CHUNKS)]


class StartRequest(BaseModel):
    lang: Literal["en", "hi"]
    consent: bool
    testId: str = Field(default="python-1", max_length=40)


class AnswerRequest(BaseModel):
    target: str | None = Field(default=None, max_length=20)
    code: str | None = Field(default=None, max_length=5000)
    pausedSeconds: float = Field(default=0, ge=0, le=600)


class EventsRequest(BaseModel):
    events: list[dict[str, Any]] = Field(max_length=500)


class FinishRequest(BaseModel):
    chunks: int = Field(ge=0, le=MAX_CHUNKS)


def _owned(db: Session, live_test_id: str, user: User, *, open_only: bool = True, lock: bool = True) -> LiveTest:
    require_type(user, "student")
    test = db.get(LiveTest, live_test_id, with_for_update=lock)
    if test is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    if test.user_id != user.id:
        raise HTTPException(status_code=403, detail="FORBIDDEN")
    if open_only and test.finished_at is not None:
        raise _WrongState()
    return test


def _lock(db: Session, test: LiveTest) -> None:
    """Re-reads the row and holds it until commit. Never held while calling another service."""
    db.refresh(test, with_for_update=True)
    if test.finished_at is not None:
        raise _WrongState()


class _WrongState(Exception):
    pass


def _folder(test_id: str) -> Path:
    return Path(get_settings().upload_dir) / "live-tests" / test_id


def recording_path(test_id: str) -> Path:
    return _folder(test_id) / "recording.webm"


def review_recording_and_log(test_id: str) -> None:
    """Runs after the reply. Flags are for the admin to read: they never hold a test back."""
    with SessionLocal() as db:
        test = db.get(LiveTest, test_id)
        events = [entry for entry in test.events if entry.get("type") not in REPLAY_ONLY]
    path = recording_path(test_id)
    # Larger recordings cannot be sent in one request; a reviewer still has the file.
    small = path.exists() and path.stat().st_size <= 14 * 1024 * 1024
    video = base64.b64encode(path.read_bytes()).decode() if small else ""
    try:
        reply = integrity_post_sync("/integrity/live/review", {"events": events, "video": video}, timeout=120)
        flags, ai_reviewed = reply["flags"], reply["aiReviewed"]
    except (IntegrityUnavailable, KeyError):
        ai_reviewed = False
        flags = [{"code": "NOT_CHECKED", "severity": "medium", "source": "system",
                  "reason": {"en": "The automatic check did not run.", "hi": "स्वचालित जाँच नहीं चली।"}}]
    with SessionLocal() as db:
        test = db.get(LiveTest, test_id, with_for_update=True)
        if test.review_status == "processing":  # a reviewer may have decided already
            test.review_status, test.flags, test.ai_reviewed = "clear", flags, ai_reviewed
            db.commit()
        student_id = test.user_id
    from app.scoring import score_student  # it needs this module too

    score_student(student_id, SessionLocal, integrity_post_sync)


def _public_step(test: LiveTest, step_id: str) -> dict[str, Any]:
    for step in test.public["steps"]:
        if step["id"] == step_id:
            return step
    raise HTTPException(status_code=404, detail="NOT_FOUND")


@router.post("")
def start(payload: StartRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, "student")
    if not payload.consent:
        return api_error("VALIDATION", "Consent is required.")
    test_id = "live_" + uuid.uuid4().hex
    try:
        generated = integrity_post_sync("/integrity/live/steps", {"seed": uuid.uuid4().hex, "testId": payload.testId})
        public, private = generated["public"], generated["private"]
    except (IntegrityUnavailable, KeyError):
        return api_error("RUNNER_BUSY", "The test service is unavailable. Try again.")
    db.add(LiveTest(id=test_id, user_id=user.id, lang=payload.lang, test_id=payload.testId, public=public, private=private, steps={}, events=[]))
    db.commit()
    return {"id": test_id, **public}


@router.post("/{live_test_id}/steps/{step_id}/open")
def open_step(live_test_id: TestId, step_id: StepId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    test = _owned(db, live_test_id, user)
    step = _public_step(test, step_id)
    state = test.steps.get(step_id, {"opens": 0, "passed": False})
    if state["passed"] or state.get("answered") or state["opens"] >= MAX_OPENS:
        return api_error("WRONG_STATE", "This step cannot be started again.")
    order = [item["id"] for item in test.public["steps"]]
    if any(later in test.steps for later in order[order.index(step_id) + 1:]):
        return api_error("WRONG_STATE", "A later step has started, so this one is closed.")
    state = {**state, "opens": state["opens"] + 1, "openedAt": utc_now().isoformat()}
    test.steps = {**test.steps, step_id: state}
    db.commit()
    return {"seconds": step["seconds"]}


@router.post("/{live_test_id}/steps/{step_id}/answer")
def answer_step(
    live_test_id: TestId,
    step_id: StepId,
    payload: AnswerRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    test = _owned(db, live_test_id, user, lock=False)
    step = _public_step(test, step_id)
    if step["kind"] == "oral":
        return api_error("VALIDATION", "This step is answered by voice.")
    if step["kind"] == "point" and not payload.target:
        return api_error("VALIDATION", "Choose a place in the code.")
    state = test.steps.get(step_id)
    if state is None:
        return api_error("WRONG_STATE", "Start the step first.")
    if state["passed"] or state.get("answered"):
        return {"passed": state["passed"]}
    elapsed = (utc_now() - _parse(state["openedAt"])).total_seconds()
    paused = min(payload.pausedSeconds, MAX_PAUSE_SECONDS)
    if elapsed > step["seconds"] + paused + GRACE_SECONDS:
        return {"passed": False}
    try:
        reply = integrity_post_sync(
            "/integrity/live/check",
            {"private": test.private, "stepId": step_id, "answer": payload.model_dump(exclude={"pausedSeconds"}, exclude_none=True)},
        )
    except IntegrityUnavailable:
        return api_error("RUNNER_BUSY", "The test service is unavailable. Try again.")
    passed = reply.get("passed") is True
    final = step["kind"] == "point"  # the first submitted place counts, right or wrong; an edit is checked while typing
    if passed or final:
        _lock(db, test)
        state = test.steps[step_id]
        if state["passed"] or state.get("answered"):  # another answer was stored while this one was checked
            return {"passed": state["passed"]}
        state = {**state, "passed": passed}
        if final:
            state |= {"answered": True, "target": payload.target}
        if passed:
            state |= {"seconds": round(max(elapsed - paused, 0), 1), "pausedSeconds": round(paused, 1)}
        test.steps = {**test.steps, step_id: state}
        db.commit()
    return {"passed": passed}


@router.post("/{live_test_id}/steps/{step_id}/speak")
def speak_step(
    live_test_id: TestId,
    step_id: StepId,
    data: Annotated[bytes, Body(media_type="audio/wav")] = b"",
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """One spoken answer. The first one counts. Its sound is only kept in the recording of the whole test."""
    test = _owned(db, live_test_id, user, lock=False)
    step = _public_step(test, step_id)
    if step["kind"] != "oral" or len(data) > MAX_ORAL_BYTES:
        return api_error("VALIDATION", "This is not a short spoken answer.")
    state = test.steps.get(step_id)
    if state is None:
        return api_error("WRONG_STATE", "Start the step first.")
    if state.get("answered"):
        return {"passed": state["passed"], "heard": state["heard"]}
    elapsed = (utc_now() - _parse(state["openedAt"])).total_seconds()
    if elapsed > step["seconds"] + ORAL_GRACE_SECONDS:
        return {"passed": False, "heard": ""}
    try:
        reply = integrity_post_sync("/integrity/live/oral", {
            "step": step, "private": {step_id: test.private[step_id]}, "audio": base64.b64encode(data).decode(), "lang": test.lang,
        }, timeout=60)
        passed, heard = reply["passed"] is True, str(reply["heard"])
    except (IntegrityUnavailable, KeyError):
        return api_error("RUNNER_BUSY", "The answer could not be checked yet. Try again.")
    _lock(db, test)
    state = test.steps[step_id]
    if not state.get("answered"):
        state = {**state, "answered": True, "passed": passed, "heard": heard, "seconds": round(min(elapsed, step["seconds"]), 1)}
        test.steps = {**test.steps, step_id: state}
        db.commit()
    return {"passed": state["passed"], "heard": state["heard"]}


def _parse(value: str):
    from datetime import datetime

    return datetime.fromisoformat(value)


@router.post("/{live_test_id}/events")
def add_events(live_test_id: TestId, payload: EventsRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    test = _owned(db, live_test_id, user)
    # Each entry carries a sequence number, so a retried request adds nothing twice.
    known = {entry.get("seq") for entry in test.events}
    fresh = [e for e in payload.events if isinstance(e.get("seq"), int) and e["seq"] not in known]
    test.events = (test.events + fresh)[:MAX_EVENTS]
    db.commit()
    return {"accepted": len(payload.events)}


@router.put("/{live_test_id}/recording/{seq}")
def add_recording(
    live_test_id: TestId,
    seq: Sequence,
    data: Annotated[bytes, Body(media_type="application/octet-stream")],
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _owned(db, live_test_id, user, lock=False)
    if not data:
        return api_error("VALIDATION", "Empty recording piece.")
    folder = _folder(live_test_id)
    folder.mkdir(parents=True, exist_ok=True)
    used = sum(f.stat().st_size for f in folder.glob("*.part") if f.stem != f"{seq:05d}")
    if used + len(data) > MAX_RECORDING_BYTES:
        return api_error("VALIDATION", "The recording is too large.")
    (folder / f"{seq:05d}.part").write_bytes(data)
    return {"seq": seq}


@router.post("/{live_test_id}/finish")
def finish(
    live_test_id: TestId,
    payload: FinishRequest,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    test = _owned(db, live_test_id, user, open_only=False)
    folder = _folder(live_test_id)
    if test.finished_at is None:
        parts = [folder / f"{n:05d}.part" for n in range(payload.chunks)]
        missing = [p for p in parts if not p.exists()]
        # The pieces joined in order are one playable file. A gap ends it early.
        usable = parts[: parts.index(missing[0])] if missing else parts
        if usable:
            with (folder / "recording.webm").open("wb") as out:
                for part in usable:
                    out.write(part.read_bytes())
        test.finished_at = utc_now()
        test.recording_chunks = payload.chunks
        test.recording_missing = len(missing)
        test.review_status = "processing"
        db.commit()
        background.add_task(review_recording_and_log, test.id)
    results = []
    for step in test.public["steps"]:
        state = test.steps.get(step["id"], {})
        results.append(
            {
                "id": step["id"],
                "prompt": step["prompt"],
                "passed": bool(state.get("passed")),
                "seconds": state.get("seconds"),
                "repeats": max(state.get("opens", 1) - 1, 0),
            }
        )
    recording = folder / "recording.webm"
    return {
        "results": results,
        "recording": {
            "bytes": recording.stat().st_size if recording.exists() else 0,
            "missing": test.recording_missing,
        },
    }


@router.post("/{live_test_id}/hear")
def hear(
    live_test_id: TestId,
    data: Annotated[bytes, Body(media_type="audio/wav")],
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Writes down one sentence for the microphone check. The sound is not kept."""
    test = _owned(db, live_test_id, user, lock=False)
    used = test.private.get("hears", 0)
    if used >= MAX_HEARS:
        return api_error("WRONG_STATE", "The microphone check was used too often.")
    if not data or len(data) > MAX_SENTENCE_BYTES:
        return api_error("VALIDATION", "The recording must be a short sentence.")
    _lock(db, test)
    test.private = {**test.private, "hears": used + 1}
    db.commit()
    try:
        reply = integrity_post_sync("/integrity/live/hear", {"audio": base64.b64encode(data).decode(), "lang": test.lang}, timeout=12)
        return {"text": reply["text"]}
    except (IntegrityUnavailable, KeyError):
        return api_error("RUNNER_BUSY", "Speech recognition is unavailable.")


@router.post("/{live_test_id}/voice-token")
def voice_token(live_test_id: TestId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    test = _owned(db, live_test_id, user, lock=False)
    if test.voice_tokens >= MAX_VOICE_TOKENS:
        return api_error("WRONG_STATE", "Voice help was already used for this test.")
    try:
        reply = integrity_post_sync("/integrity/live-token", {"attempt": test.voice_tokens})
        if not reply.get("token"):
            raise IntegrityUnavailable("No voice.")
    except IntegrityUnavailable:
        return api_error("RUNNER_BUSY", "Voice help is unavailable.")
    _lock(db, test)
    test.voice_tokens += 1
    db.commit()
    return reply


def register(app) -> None:
    async def wrong_state(request: Request, exc: _WrongState):
        return api_error("WRONG_STATE", "This test is already finished.")

    app.add_exception_handler(_WrongState, wrong_state)
    app.include_router(router)
