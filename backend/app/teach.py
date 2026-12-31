"""Teach the AI: a student explains a topic, the AI asks one doubt per step and writes a report.

The student's code runs only in their browser. A finished lesson gives the Teach the AI badge; the
report never changes a test score or decides the badge.
See contracts/teach-ai.md.
"""
import base64
import json
import uuid
from pathlib import Path
from typing import Annotated, Any, Literal

from fastapi import APIRouter, BackgroundTasks, Body, Depends, File, Form, HTTPException, UploadFile
from fastapi import Path as PathParameter
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.clock import utc_now
from app.config import get_settings
from app.db import SessionLocal, get_db
from app.errors import api_error
from app.integrity_client import IntegrityUnavailable, integrity_post_sync
from app.models import TeachSession, User
from app.permissions import require_type

router = APIRouter(prefix="/api/teach")

MAX_SESSIONS = 30  # for one student; each may keep a recording
MAX_EVENTS = 12_000
MAX_EVENT_CHARS = 40_000  # 5000 characters of code or Hindi notes, escaped
MAX_EVENT_BYTES = 3 * 1024 * 1024  # all events of one session
MAX_CHUNKS = 720  # one hour of five-second pieces
MAX_RECORDING_BYTES = 100 * 1024 * 1024
MAX_AUDIO_BYTES = 2 * 1024 * 1024
MAX_CODE = 5000
MAX_TEXT = 5000
ENOUGH_WORDS = 10  # said or typed in each step, for the badge

TOPICS = [
    {"id": "py-average", "title": "Average of a list", "language": "python",
     "starterCode": "def average(numbers):\n    return sum(numbers) / len(numbers)\n\nprint(average([2, 4, 6]))\n"},
    {"id": "js-reverse", "title": "Reverse a string", "language": "javascript",
     "starterCode": "function reverse(text) {\n  return text.split('').reverse().join('');\n}\n\nconsole.log(reverse('hunar'));\n"},
    {"id": "py-count", "title": "Count words", "language": "python",
     "starterCode": "def count_words(text):\n    counts = {}\n    for word in text.split():\n        counts[word] = counts.get(word, 0) + 1\n    return counts\n\nprint(count_words('a b a'))\n"},
]
STEP_TITLES = ["What it does", "Walk through the code", "Run it and show an edge case"]
FIXED_QUESTIONS = {
    "en": ["What problem does this code solve, and for what input would you use it?",
           "Which line is the most important one, and what happens without it?",
           "Which input could break this code, and why?"],
    "hi": ["Yeh code kaunsa problem solve karta hai, aur kis input ke liye use karoge?",
           "Sabse important line kaunsi hai, aur uske bina kya hoga?",
           "Kaunsa input is code ko break kar sakta hai, aur kyun?"],
}

SessionId = Annotated[str, PathParameter(alias="id", pattern=r"^teach_[0-9a-f]{32}$")]
StepNumber = Annotated[int, PathParameter(alias="n", ge=1, le=len(STEP_TITLES))]
Sequence = Annotated[int, PathParameter(ge=0, lt=MAX_CHUNKS)]


class StartRequest(BaseModel):
    topicId: str = Field(max_length=40)
    lang: Literal["en", "hi"]
    consent: bool


class Event(BaseModel):
    t: int = Field(ge=0, le=24 * 3600 * 1000)
    type: Literal["pointer", "select", "code", "notes", "run", "step"]
    data: dict[str, Any]


class EventsRequest(BaseModel):
    events: list[Event] = Field(max_length=500)


class FinishRequest(BaseModel):
    chunks: int = Field(ge=0, le=MAX_CHUNKS)


def _owned(db: Session, session_id: str, user: User, *, lock: bool = False) -> TeachSession:
    require_type(user, "student")
    session = db.get(TeachSession, session_id, with_for_update=lock, populate_existing=lock)
    if session is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    if session.user_id != user.id:
        raise HTTPException(status_code=403, detail="FORBIDDEN")
    return session


def _closed():
    return api_error("WRONG_STATE", "This session is already finished.")


def _folder(session_id: str) -> Path:
    return Path(get_settings().upload_dir) / "teach" / session_id


def _clean(value: str, limit: int) -> str:
    return value.replace("\x00", "")[:limit]


def _topic(topic_id: str) -> dict[str, str]:
    return next(topic for topic in TOPICS if topic["id"] == topic_id)


def _view(session: TeachSession) -> dict[str, Any]:
    steps = []
    for number, title in enumerate(STEP_TITLES, 1):
        state = session.steps.get(str(number), {})
        steps.append({"n": number, "title": title,
                      **{key: state.get(key, "") for key in ("heard", "code", "notes", "output", "question", "answer")}})
    return {"id": session.id, "topic": _topic(session.topic_id), "lang": session.lang, "status": session.status,
            "steps": steps, "report": session.report if session.status == "ready" else None}


def _is_taught(status: str, steps: dict[str, Any]) -> bool:
    """Finished, and the student explained something in every step. Code alone is not teaching."""
    own = [" ".join(steps.get(str(n), {}).get(key, "") for key in ("heard", "notes", "answer"))
           for n in range(1, len(STEP_TITLES) + 1)]
    return status != "open" and all(len(words.split()) >= ENOUGH_WORDS for words in own)


def has_taught(db: Session, student_id: str) -> bool:
    # Only these two: the events of a session can be large.
    rows = db.execute(select(TeachSession.status, TeachSession.steps).where(TeachSession.user_id == student_id))
    return any(_is_taught(status, steps) for status, steps in rows)


def _audio(upload: UploadFile | None) -> tuple[str, str] | None:
    """The sound as base64 and its type; None when it is too large."""
    if upload is None:
        return "", ""
    data = upload.file.read(MAX_AUDIO_BYTES + 1)
    if len(data) > MAX_AUDIO_BYTES:
        return None
    return base64.b64encode(data).decode(), (upload.content_type or "audio/webm")[:100]


def make_report(session_id: str) -> None:
    """Runs after the reply."""
    with SessionLocal() as db:
        session = db.get(TeachSession, session_id)
        view = _view(session)
    body = {"lang": view["lang"], "topic": view["topic"]["title"],
            "steps": [{key: value for key, value in step.items() if key != "n"} for step in view["steps"]]}
    report = None
    try:
        reply = integrity_post_sync("/integrity/teach/report", body, timeout=120)
        report = {"score": max(0, min(100, int(reply["score"]))),
                  **{key: [str(item) for item in reply[key]] for key in ("explained", "mistakes", "missed")}}
    except (IntegrityUnavailable, KeyError, TypeError, ValueError):
        pass
    with SessionLocal() as db:
        session = db.get(TeachSession, session_id, with_for_update=True)
        session.report, session.status = report, "ready" if report else "failed"
        db.commit()


@router.get("/topics")
def topics(user: User = Depends(get_current_user)):
    require_type(user, "student")
    return TOPICS


@router.post("")
def start(payload: StartRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, "student")
    if not payload.consent:
        return api_error("VALIDATION", "Consent is required.")
    if payload.topicId not in {topic["id"] for topic in TOPICS}:
        return api_error("VALIDATION", "Unknown topic.")
    if len(db.scalars(select(TeachSession.id).where(TeachSession.user_id == user.id)).all()) >= MAX_SESSIONS:
        return api_error("WRONG_STATE", "You have reached the limit of teaching sessions.")
    session = TeachSession(id="teach_" + uuid.uuid4().hex, user_id=user.id, topic_id=payload.topicId,
                           lang=payload.lang, status="open", steps={}, events=[])
    db.add(session)
    db.commit()
    return _view(session)


@router.get("")
def history(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, "student")
    found = db.scalars(select(TeachSession).where(TeachSession.user_id == user.id).order_by(TeachSession.created_at.desc()))
    return [{"id": s.id, "topicId": s.topic_id, "title": _topic(s.topic_id)["title"],
             "takenAt": s.created_at.isoformat().replace("+00:00", "Z"), "status": s.status,
             "score": s.report["score"] if s.status == "ready" else None} for s in found]


@router.get("/{id}")
def read(session_id: SessionId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return _view(_owned(db, session_id, user))


@router.post("/{id}/events")
def add_events(session_id: SessionId, payload: EventsRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    session = _owned(db, session_id, user, lock=True)
    if session.status != "open":
        return _closed()
    stored = list(session.events)
    known = {json.dumps(e, sort_keys=True) for e in stored}  # a retried request adds nothing twice
    size = sum(map(len, known))
    for event in payload.events:
        text = json.dumps(event.model_dump(), sort_keys=True)
        if len(text) > MAX_EVENT_CHARS or "\\u0000" in text:
            return api_error("VALIDATION", "An event is too large or not valid.")
        if text not in known and len(stored) < MAX_EVENTS and size + len(text) <= MAX_EVENT_BYTES:
            stored.append(event.model_dump())
            known.add(text)
            size += len(text)
    session.events = stored
    db.commit()
    return {"accepted": len(payload.events)}


@router.post("/{id}/steps/{n}/doubt")
def doubt(
    session_id: SessionId,
    number: StepNumber,
    audio: UploadFile | None = File(None),
    code: str = Form(""),
    notes: str = Form(""),
    output: str = Form(""),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    session = _owned(db, session_id, user)
    if session.status != "open":
        return _closed()
    state = session.steps.get(str(number), {})
    if state.get("question"):  # one doubt for each step
        return {"heard": state["heard"], "question": state["question"]}
    sound = _audio(audio)
    if sound is None or len(code) > MAX_CODE or len(notes) > MAX_TEXT or len(output) > MAX_TEXT:
        return api_error("VALIDATION", "The step is too large.")
    code, notes, output = _clean(code, MAX_CODE), _clean(notes, MAX_TEXT), _clean(output, MAX_TEXT)
    lang, title = session.lang, _topic(session.topic_id)["title"]
    db.rollback()  # no transaction is held while calling another service
    try:
        reply = integrity_post_sync("/integrity/teach/doubt", {
            "lang": lang, "topic": title, "stepTitle": STEP_TITLES[number - 1], "code": code, "notes": notes,
            "output": output, "audioBase64": sound[0], "audioType": sound[1]}, timeout=45)
        heard, question = _clean(str(reply["heard"]), MAX_TEXT), _clean(str(reply["question"]), 1000).strip()
    except (IntegrityUnavailable, KeyError, TypeError):
        heard, question = "", ""
    session = _owned(db, session_id, user, lock=True)
    if session.status != "open":
        return _closed()
    state = session.steps.get(str(number), {})
    if not state.get("question"):
        state = {"heard": heard, "code": code, "notes": notes, "output": output,
                 "question": question or FIXED_QUESTIONS[lang][number - 1], "answer": ""}
        session.steps = {**session.steps, str(number): state}
        db.commit()
    return {"heard": state["heard"], "question": state["question"]}


@router.post("/{id}/steps/{n}/answer")
def answer(
    session_id: SessionId,
    number: StepNumber,
    audio: UploadFile | None = File(None),
    text: str = Form(""),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    session = _owned(db, session_id, user)
    if session.status != "open":
        return _closed()
    if str(number) not in session.steps:
        return api_error("WRONG_STATE", "Ask for the doubt first.")
    sound = _audio(audio)
    if sound is None or len(text) > MAX_TEXT:
        return api_error("VALIDATION", "The answer is too large.")
    lang, heard = session.lang, ""
    db.rollback()
    if sound[0]:
        try:
            reply = integrity_post_sync("/integrity/teach/hear", {"lang": lang, "audioBase64": sound[0], "audioType": sound[1]}, timeout=30)
            heard = _clean(str(reply["heard"]), MAX_TEXT)
        except (IntegrityUnavailable, KeyError, TypeError):
            pass  # the typed text is still saved
    session = _owned(db, session_id, user, lock=True)
    if session.status != "open":
        return _closed()
    said = "\n".join(part for part in (_clean(text, MAX_TEXT).strip(), heard.strip()) if part)
    if said:  # a later answer replaces the earlier one
        session.steps = {**session.steps, str(number): {**session.steps[str(number)], "answer": said}}
        db.commit()
    return {"heard": heard}


@router.put("/{id}/recording/{seq}")
def add_recording(
    session_id: SessionId,
    seq: Sequence,
    data: Annotated[bytes, Body(media_type="application/octet-stream")],
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if _owned(db, session_id, user).status != "open":
        return _closed()
    if not data:
        return api_error("VALIDATION", "Empty recording piece.")
    folder = _folder(session_id)
    folder.mkdir(parents=True, exist_ok=True)
    used = sum(f.stat().st_size for f in folder.glob("*.part") if f.stem != f"{seq:05d}")
    if used + len(data) > MAX_RECORDING_BYTES:
        return api_error("VALIDATION", "The recording is too large.")
    (folder / f"{seq:05d}.part").write_bytes(data)
    return {"seq": seq}


@router.post("/{id}/finish")
def finish(
    session_id: SessionId,
    payload: FinishRequest,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    session = _owned(db, session_id, user, lock=True)
    if session.status == "open":
        folder = _folder(session_id)
        parts = [folder / f"{n:05d}.part" for n in range(payload.chunks)]
        # The pieces joined in order are one playable file. A gap ends it early.
        usable = next((parts[:i] for i, part in enumerate(parts) if not part.exists()), parts)
        if usable:
            with (folder / "recording.webm").open("wb") as out:
                for part in usable:
                    out.write(part.read_bytes())
        session.status = "processing"
        db.commit()
        background.add_task(make_report, session.id)
    return _view(session)


def register(app) -> None:
    app.include_router(router)
