"""The peer teaching test: sessions, the live room, call signals, recordings and reports.

Rules without a database are in peer_plan.py. No lock or transaction is held while the integrity service is called.
"""
import base64
import json
import logging
import secrets
import time
import uuid
import zlib
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Body, Depends, HTTPException, Request
from fastapi import Path as PathParameter
from fastapi.responses import FileResponse
from pydantic import AwareDatetime, BaseModel, Field, field_validator
from sqlalchemy import func, or_, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app import peer_plan as rules
from app.auth import get_current_user
from app.clock import utc_now
from app.config import get_settings
from app.db import SessionLocal, get_db
from app.errors import api_error
from app.integrity_client import IntegrityUnavailable, integrity_post_sync
from app.models import PeerAudio, PeerGroup, PeerMember, PeerSession, PeerSignal, PeerTrace, PeerVideo, User
from app.permissions import require_type

router = APIRouter(prefix="/api/peer")
logger = logging.getLogger(__name__)

PLACES = 40
ROOM_PLACES = 2  # a room that two friends start themselves
ROOM_WAIT = timedelta(days=1)  # how long the first one can wait there
ROOM_STARTS_IN = timedelta(seconds=4)  # once both are in
CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # no letters that look like digits
ROOM_OPENS = timedelta(minutes=10)
FURTHEST_START = timedelta(days=365)
PRESENT = timedelta(seconds=30)  # polled this recently: counted, and placed in a group
ONLINE = timedelta(seconds=10)
PREPARE_AGAIN = timedelta(minutes=2)  # the AI challenges got lost, for example in a restart
FORM_AGAIN = timedelta(seconds=15)
AUDIO_GRACE = timedelta(seconds=90)
VIDEO_GRACE = timedelta(minutes=10)
REPORT_AFTER = timedelta(seconds=20)
REPORT_STUCK = timedelta(minutes=5)
REPORT_RETRY = timedelta(seconds=60)
RETRY_SECONDS = 60  # for lost transcripts, so that a report always ends before REPORT_STUCK
MAX_AUDIO_BYTES = 600 * 1024
MAX_VIDEO_BYTES = 900 * 1024
MAX_PIECES = 60  # of one student in one phase
ENOUGH_WORDS = 45  # to ask a question about, before half of the time is over
MAX_SIGNALS = 300  # to one student in one round
MAX_SIGNAL_BYTES = 64 * 1024
MAX_TRACE_BYTES = 128 * 1024
MAX_TRACE_JSON = 1024 * 1024
ON_BOARD = {"teach", "doubts"}  # both students see the same challenge
RECORDED = {"teach", "doubts", "explain", "answer"}
EMPTY = {"en": "", "hi": ""}

# Slow AI calls get their own threads, so they cannot hold up the room.
_workers = ThreadPoolExecutor(max_workers=16, thread_name_prefix="peer")

SessionId = Annotated[str, PathParameter(pattern=r"^peer_[0-9a-f]{32}$")]
AudioId = Annotated[str, PathParameter(pattern=r"^aud_[0-9a-f]{32}$")]
VideoId = Annotated[str, PathParameter(pattern=r"^pvid_[0-9a-f]{32}$")]
PhaseIndex = Annotated[int, PathParameter(ge=0, lt=14)]
Sequence = Annotated[int, PathParameter(ge=0, lt=10_000)]  # may jump, for example after a page reload


class NewSession(BaseModel):
    track: Literal["web", "python", "data"]
    startsAt: AwareDatetime
    pace: Literal["full", "quick"]


class JoinRequest(BaseModel):
    consent: bool
    lang: Literal["en", "hi"]


class NewRoom(JoinRequest):
    track: Literal["web", "python", "data"]
    pace: Literal["full", "quick"]


class RoomCode(JoinRequest):
    code: str = Field(min_length=4, max_length=12)


class NextRequest(BaseModel):
    phase: int = Field(ge=0, lt=14)  # so that a late click does not end the phase after it
    end: bool = False


class RoomRequest(BaseModel):
    after: int = Field(ge=0, lt=2**31)


class SignalRequest(BaseModel):
    kind: Literal["hello", "offer", "answer", "bye"]
    data: str

    @field_validator("data")
    @classmethod
    def storable(cls, value: str) -> str:
        if "\x00" in value or len(value.encode()) > MAX_SIGNAL_BYTES:
            raise ValueError("Bad signal.")
        return value


class _WrongState(Exception):
    pass


def _later(task, *args) -> None:
    def run():
        try:
            task(*args)
        except Exception:
            logger.exception("A peer teaching task failed.")

    _workers.submit(run)


def _iso(value: datetime) -> str:
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _lock(db: Session, row) -> None:
    """Re-reads the row and holds it until commit."""
    db.refresh(row, with_for_update=True)


# ---- Sessions ----


def _over_at(session: PeerSession) -> datetime:
    rounds = 1 if session.room_code else 2
    return session.over_at or (session.formed_at or session.starts_at) + timedelta(seconds=rules.total_seconds(session.pace, rounds))


def _status(session: PeerSession, now: datetime) -> str:
    if now < session.starts_at - ROOM_OPENS and not session.room_code:
        return "upcoming"
    if now < session.starts_at:
        return "open"
    return "live" if now < _over_at(session) else "over"


def _session_reply(session: PeerSession, booked: int, joined: bool, now: datetime) -> dict[str, Any]:
    return {
        "id": session.id,
        "track": session.track,
        "subjects": rules.SUBJECTS[session.track],
        "startsAt": _iso(session.starts_at),
        "pace": session.pace,
        "minutes": round(rules.total_seconds(session.pace, 1 if session.room_code else 2) / 60),
        "places": _places(session),
        "roomCode": session.room_code,
        "booked": booked,
        "joined": joined,
        "status": _status(session, now),
    }


def _places(session: PeerSession) -> int:
    return ROOM_PLACES if session.room_code else PLACES


def _booked(db: Session, session_id: str) -> int:
    return db.scalar(select(func.count()).select_from(PeerMember).where(PeerMember.session_id == session_id))


def _find(db: Session, session_id: str, *, lock: bool = False) -> PeerSession:
    session = db.get(PeerSession, session_id, with_for_update=lock)
    if session is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return session


def _membership(db: Session, session_id: str, user: User) -> PeerMember | None:
    return db.scalar(select(PeerMember).where(PeerMember.session_id == session_id, PeerMember.user_id == user.id))


def _joined(db: Session, session_id: str, user: User) -> tuple[PeerSession, PeerMember]:
    require_type(user, {"student"})
    session = _find(db, session_id)
    member = _membership(db, session_id, user)
    if member is None:
        raise HTTPException(status_code=403, detail="FORBIDDEN")
    return session, member


def _add_session(db: Session, track: str, starts_at: datetime, pace: str) -> str | None:
    """None when this track already has a session at that time."""
    return db.scalar(
        pg_insert(PeerSession)
        .values(id="peer_" + uuid.uuid4().hex, track=track, starts_at=starts_at, pace=pace, created_at=utc_now())
        .on_conflict_do_nothing()
        .returning(PeerSession.id)
    )


@router.get("/sessions")
def sessions(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student", "reviewer"})
    now = utc_now()
    for starts_at, track in rules.sunday_slots(now):
        _add_session(db, track, starts_at, "full")
    db.commit()
    mine = set(db.scalars(select(PeerMember.session_id).where(PeerMember.user_id == user.id)).all())
    query = select(PeerSession).order_by(PeerSession.starts_at, PeerSession.track)
    if user.type == "student":
        query = query.where(or_(PeerSession.starts_at > now - timedelta(days=1), PeerSession.id.in_(mine)))
        query = query.where(or_(PeerSession.room_code.is_(None), PeerSession.id.in_(mine)))
    booked = dict(db.execute(select(PeerMember.session_id, func.count()).group_by(PeerMember.session_id)).all())
    replies = [_session_reply(s, booked.get(s.id, 0), s.id in mine, now) for s in db.scalars(query).all()]
    if user.type == "student":
        replies = [r for r in replies if r["joined"] or r["status"] != "over"]
    return {"serverNow": _iso(now), "sessions": replies}


@router.post("/sessions")
def create_session(payload: NewSession, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"reviewer"})
    now = utc_now()
    if not now < payload.startsAt < now + FURTHEST_START:
        return api_error("VALIDATION", "The start must be in the future, within a year.")
    session_id = _add_session(db, payload.track, payload.startsAt, payload.pace)
    if session_id is None:
        return api_error("WRONG_STATE", "This track already has a session at that time.")
    db.commit()
    return _session_reply(_find(db, session_id), 0, False, now)


@router.post("/sessions/{session_id}/join")
def join(session_id: SessionId, payload: JoinRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    return _join(db, session_id, payload, user)


def _join(db: Session, session_id: str, payload: JoinRequest, user: User):
    if not payload.consent:
        return api_error("VALIDATION", "Consent is required.")
    session = _find(db, session_id, lock=True)
    now = utc_now()
    if now >= session.starts_at:
        return api_error("WRONG_STATE", "This session has already started.")
    member = _membership(db, session_id, user)
    if member is None:
        if _booked(db, session_id) >= _places(session):
            return api_error("WRONG_STATE", "This session is full.")
        member = PeerMember(id="mem_" + uuid.uuid4().hex, session_id=session_id, user_id=user.id, joined_at=now)
        db.add(member)
    member.lang = payload.lang
    prepare = get_settings().peer_ai_challenges and session.challenges is None and (
        session.preparing_at is None or now - session.preparing_at > PREPARE_AGAIN)
    if prepare:
        session.preparing_at = now
    db.commit()
    if prepare:
        _later(_prepare_challenges, session_id)
    return _session_reply(session, _booked(db, session_id), True, now)


@router.post("/sessions/{session_id}/leave")
def leave(session_id: SessionId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    session = _find(db, session_id, lock=True)
    now = utc_now()
    if now >= session.starts_at:
        return api_error("WRONG_STATE", "This session has already started.")
    member = _membership(db, session_id, user)
    if member is not None:
        db.delete(member)
    db.commit()
    return _session_reply(session, _booked(db, session_id), False, now)


# ---- A room two friends start themselves ----


@router.post("/rooms")
def open_room(payload: NewRoom, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """The test begins as soon as two students are in the room, at any time."""
    require_type(user, {"student"})
    if not payload.consent:
        return api_error("VALIDATION", "Consent is required.")
    now = utc_now()
    session = PeerSession(
        id="peer_" + uuid.uuid4().hex, track=payload.track, pace=payload.pace, created_at=now, starts_at=now + ROOM_WAIT,
        room_code="".join(secrets.choice(CODE_LETTERS) for _ in range(6)),
    )
    db.add(session)
    db.commit()
    return _join(db, session.id, payload, user)


@router.post("/rooms/join")
def join_room(payload: RoomCode, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    session = db.scalar(select(PeerSession).where(PeerSession.room_code == payload.code.strip().upper()))
    if session is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    if _membership(db, session.id, user) is not None:  # coming back
        return _session_reply(session, _booked(db, session.id), True, utc_now())
    return _join(db, session.id, payload, user)


def _begin_when_both_are_in(db: Session, session: PeerSession, now: datetime) -> None:
    here = select(func.count()).select_from(PeerMember).where(
        PeerMember.session_id == session.id, PeerMember.last_seen_at >= now - ONLINE)
    if session.starts_at - now <= ROOM_STARTS_IN or db.scalar(here) < ROOM_PLACES:
        return
    _lock(db, session)
    if session.starts_at - now > ROOM_STARTS_IN:
        session.starts_at = now + ROOM_STARTS_IN
    db.commit()


@router.post("/sessions/{session_id}/next")
def next_phase(session_id: SessionId, payload: NextRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Friends in their own room can go on early, or end the whole test."""
    member, group = _grouped(db, session_id, user)
    session = _find(db, session_id)
    _lock(db, group)
    now = utc_now()
    phase = rules.current_phase(group.plan, now)
    if not session.room_code or phase is None:
        raise _WrongState()
    if phase["index"] != payload.phase:
        return {"moved": False}
    ready = {*phase.get("ready", []), member.slot}
    here = set(db.scalars(select(PeerMember.slot).where(PeerMember.group_id == group.id, PeerMember.last_seen_at >= now - ONLINE)))
    moved = payload.end or not (rules.may_end(phase, member.slot) & here) - ready
    if moved:
        group.plan = rules.end_early(group.plan, phase["index"], now, everything=payload.end)
        session.over_at = rules.ends(group.plan[-1])
    else:
        group.plan = [{**p, "ready": sorted(ready)} if p["index"] == phase["index"] else p for p in group.plan]
    db.commit()
    return {"moved": moved}


# ---- Forming the groups ----


def _is_text(value: Any) -> bool:
    return isinstance(value, dict) and all(isinstance(value.get(lang), str) for lang in ("en", "hi"))


def _fetch_challenges(track: str, seed: str, ai: bool) -> list[dict[str, Any]]:
    reply = integrity_post_sync("/integrity/peer/challenges", {"track": track, "seed": seed, "ai": ai}, timeout=60 if ai else 10)
    try:
        challenges = reply["challenges"]
        usable = len(challenges) == 4 and all(
            _is_text(c["private"]["question"])
            and all(_is_text(c["public"][name]) for name in ("subject", "title", "task"))
            and isinstance(c["public"]["code"], str)
            for c in challenges
        )
    except (KeyError, TypeError) as exc:
        raise IntegrityUnavailable("Bad challenges.") from exc
    if not usable:
        raise IntegrityUnavailable("Bad challenges.")
    return challenges


def _prepare_challenges(session_id: str) -> None:
    """Runs after the first student joins, if peer_ai_challenges is on. If it fails, forming uses the bank."""
    with SessionLocal() as db:
        track = db.get(PeerSession, session_id).track
    try:
        challenges = _fetch_challenges(track, session_id, True)
    except IntegrityUnavailable:
        return
    with SessionLocal() as db:
        session = db.get(PeerSession, session_id, with_for_update=True)
        if session.challenges is None:
            session.challenges = challenges
            db.commit()


def _form_groups(db: Session, session: PeerSession) -> None:
    """Called by every poll after the start until it has worked once."""
    fetched = None
    if session.challenges is None:
        _lock(db, session)
        now = utc_now()
        busy = session.forming_at is not None and now - session.forming_at < FORM_AGAIN
        if session.formed_at is not None or (session.challenges is None and busy):
            db.commit()
            return
        if session.challenges is None:
            session.forming_at = now  # one poll asks, the others wait
            db.commit()
            try:
                fetched = _fetch_challenges(session.track, session.id, False)
            except IntegrityUnavailable:
                _lock(db, session)
                session.forming_at = None
                db.commit()
                return
    _lock(db, session)
    if session.formed_at is None:
        now = utc_now()
        if session.challenges is None:
            session.challenges = fetched
        present = db.scalars(
            select(PeerMember)
            .where(PeerMember.session_id == session.id, PeerMember.last_seen_at >= now - PRESENT)
            .order_by(PeerMember.checked_in_at, PeerMember.id)
        ).all()
        if now >= _over_at(session):
            present = []  # nobody came in time
        used = 0
        for number, size in enumerate(rules.group_sizes(len(present)), start=1):
            group = PeerGroup(
                id="grp_" + uuid.uuid4().hex, session_id=session.id, number=number,
                plan=rules.build_plan(now, session.pace, size), challenges=session.challenges, questions={},
            )
            db.add(group)
            for slot, member in enumerate(present[used:used + size]):
                member.group_id, member.slot = group.id, slot
            used += size
            if session.room_code:
                session.over_at = rules.ends(group.plan[-1])
        session.formed_at = now
    db.commit()


# ---- The room ----


def _ice_servers() -> list[dict[str, Any]]:
    settings = get_settings()
    servers: list[dict[str, Any]] = [{"urls": "stun:stun.l.google.com:19302"}]
    if settings.turn_url:
        servers.append({"urls": settings.turn_url, "username": settings.turn_username, "credential": settings.turn_password})
    return servers


def _code_of(db: Session, member: PeerMember) -> str:
    return db.get(User, member.user_id).candidate_code or ""


def _card(phase: dict[str, Any], slot: int, challenges: list[dict[str, Any]]) -> dict[str, Any]:
    public = challenges[rules.topic_of(phase, slot)]["public"]
    card = {name: public[name] for name in ("subject", "title", "task", "code")}
    # The student must explain from memory.
    return {**card, "task": EMPTY, "code": ""} if phase["kind"] in ("explain", "answer") else card


def _keep_question(db: Session, group: PeerGroup, phase: dict[str, Any], slot: int, question: dict[str, str], *, early: bool = False) -> dict[str, str] | None:
    """The first question stored for a phase stays. An early one is too late once the phase has begun."""
    key = rules.question_key(phase["index"], slot)
    _lock(db, group)
    phase = group.plan[phase["index"]]  # it may have moved
    if group.questions.get(key) is None and not (early and utc_now() >= rules.starts(phase)):
        group.questions = {**group.questions, key: question}
    db.commit()
    return group.questions.get(key)


def _question(db: Session, group: PeerGroup, phase: dict[str, Any], slot: int) -> dict[str, str] | None:
    if phase["kind"] not in ("doubts", "answer"):
        return None
    who = rules.teacher_of(phase, slot) if phase["kind"] == "doubts" else slot
    ready = group.questions.get(rules.question_key(phase["index"], who))
    if ready is None:
        prepared = group.challenges[rules.topic_of(phase, slot)]["private"]["question"]
        ready = _keep_question(db, group, phase, who, prepared)
    return {"en": ready["en"], "hi": ready["hi"]}


@router.post("/sessions/{session_id}/room")
def room(session_id: SessionId, payload: RoomRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    session, member = _joined(db, session_id, user)
    now = utc_now()
    if _status(session, now) == "upcoming":
        return api_error("WRONG_STATE", "The room opens 10 minutes before the start.")
    member.last_seen_at = now
    member.checked_in_at = member.checked_in_at or now
    db.commit()
    if session.room_code and session.formed_at is None:
        _begin_when_both_are_in(db, session, now)
    if now >= session.starts_at and session.formed_at is None:
        _form_groups(db, session)
        db.refresh(member)
        now = utc_now()

    group = db.get(PeerGroup, member.group_id) if member.group_id else None
    phase = rules.current_phase(group.plan, now) if group else None
    if session.formed_at is None:
        status = "waiting"
    elif group is None:
        status = "not_matched"
    else:
        status = "live" if phase else "finished"
        _start_report(db, group)
    reply: dict[str, Any] = {
        "status": status,
        "serverNow": _iso(now),
        "startsAt": _iso(session.starts_at),
        "checkedIn": db.scalar(select(func.count()).select_from(PeerMember).where(
            PeerMember.session_id == session_id, PeerMember.last_seen_at >= now - PRESENT)),
        "segmentSeconds": rules.SEGMENT_SECONDS[session.pace],
        "phaseCount": len(group.plan) if group else 2 * len(rules.ROUND_PHASES),
        "roomCode": session.room_code,
        "phase": None, "me": None, "partner": None, "offerer": False, "card": None, "question": None,
        "signals": [],
        "iceServers": _ice_servers(),
    }
    if phase is None:
        return reply

    slot, number = member.slot, phase["round"]
    teacher = rules.teacher_of(phase, slot)
    partner = db.scalar(select(PeerMember).where(
        PeerMember.group_id == group.id, PeerMember.slot == rules.partner_of(number, slot)))
    signals = db.scalars(
        select(PeerSignal)
        .where(PeerSignal.group_id == group.id, PeerSignal.round == number, PeerSignal.to_slot == slot, PeerSignal.id > payload.after)
        .order_by(PeerSignal.id)
    ).all()
    reply.update(
        phase={
            "index": phase["index"], "kind": phase["kind"], "round": number, "rounds": group.plan[-1]["round"],
            "startsAt": _iso(rules.starts(phase)), "endsAt": _iso(rules.ends(phase)),
            "youTeach": None if teacher is None else teacher == slot,
            "ready": phase.get("ready", []),
        },
        me={"slot": slot, "candidateCode": _code_of(db, member)},
        partner={"slot": partner.slot, "candidateCode": _code_of(db, partner), "online": now - partner.last_seen_at < ONLINE},
        offerer=rules.pair_of(number, slot)[0] == slot,
        card=_card(phase, slot, group.challenges),
        question=_question(db, group, phase, slot),
        signals=[{"id": s.id, "kind": s.kind, "data": s.data} for s in signals],
    )
    return reply


def _grouped(db: Session, session_id: str, user: User) -> tuple[PeerMember, PeerGroup]:
    member = _joined(db, session_id, user)[1]
    if member.group_id is None:
        raise _WrongState()
    return member, db.get(PeerGroup, member.group_id)


@router.post("/sessions/{session_id}/signals")
def send_signal(session_id: SessionId, payload: SignalRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    member, group = _grouped(db, session_id, user)
    _lock(db, member)  # one sender's signals are numbered in the order they become visible
    phase = rules.current_phase(group.plan, utc_now())
    if phase is None:
        raise _WrongState()
    to_slot = rules.partner_of(phase["round"], member.slot)
    sent = db.scalar(select(func.count()).select_from(PeerSignal).where(
        PeerSignal.group_id == group.id, PeerSignal.round == phase["round"], PeerSignal.to_slot == to_slot))
    if sent >= MAX_SIGNALS:
        return api_error("WRONG_STATE", "Too many call messages in this round.")
    signal = PeerSignal(group_id=group.id, round=phase["round"], to_slot=to_slot, kind=payload.kind, data=payload.data)
    db.add(signal)
    db.commit()
    return {"id": signal.id}


# ---- Audio and video pieces ----


def _piece_path(piece: PeerAudio | PeerVideo) -> Path:
    return Path(get_settings().upload_dir) / "peer" / piece.session_id / piece.group_id / f"{piece.id}.webm"


def _store_piece(db: Session, group: PeerGroup, piece: PeerAudio | PeerVideo, data: bytes, max_bytes: int, grace: timedelta) -> bool:
    """Checks and keeps one recorded piece. False when it was already here."""
    model = type(piece)
    if not data or len(data) > max_bytes:
        raise HTTPException(status_code=422, detail=f"A piece must have 1 byte to {max_bytes // 1024} KB.")
    if piece.phase >= len(group.plan):
        raise HTTPException(status_code=422, detail="There is no such phase.")
    part = group.plan[piece.phase]
    if part["kind"] not in RECORDED or not rules.starts(part) <= piece.received_at <= rules.ends(part) + grace:
        raise _WrongState()
    known = db.scalars(select(model.seq).where(
        model.group_id == group.id, model.slot == piece.slot, model.phase == piece.phase)).all()
    if piece.seq in known:
        return False
    if len(known) >= MAX_PIECES:
        raise HTTPException(status_code=422, detail="Too many pieces for this phase.")
    # The file comes first and has its own name, so of two equal uploads one row and one file remain.
    path = _piece_path(piece)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    values = {column.key: getattr(piece, column.key) for column in model.__table__.columns}
    added = db.scalar(pg_insert(model).values(values).on_conflict_do_nothing().returning(model.id))
    db.commit()
    if added is None:
        path.unlink(missing_ok=True)
    return added is not None


@router.put("/sessions/{session_id}/audio/{phase}/{seq}")
def add_audio(
    session_id: SessionId,
    phase: PhaseIndex,
    seq: Sequence,
    data: Annotated[bytes, Body(media_type="audio/webm")],
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    member, group = _grouped(db, session_id, user)
    listening = phase < len(group.plan) and rules.part_kind(group.plan[phase], member.slot) is None
    audio = PeerAudio(id="aud_" + uuid.uuid4().hex, session_id=session_id, group_id=group.id, slot=member.slot,
                      phase=phase, seq=seq, received_at=utc_now(), status="kept" if listening else "pending")
    if _store_piece(db, group, audio, data, MAX_AUDIO_BYTES, AUDIO_GRACE) and not listening:
        _later(_hear_piece, audio.id)
    return {"phase": phase, "seq": seq}


@router.put("/sessions/{session_id}/video/{phase}/{seq}")
def add_video(
    session_id: SessionId,
    phase: PhaseIndex,
    seq: Sequence,
    data: Annotated[bytes, Body(media_type="video/webm")],
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    member, group = _grouped(db, session_id, user)
    video = PeerVideo(id="pvid_" + uuid.uuid4().hex, session_id=session_id, group_id=group.id, slot=member.slot,
                      phase=phase, seq=seq, received_at=utc_now(), bytes=len(data))
    _store_piece(db, group, video, data, MAX_VIDEO_BYTES, VIDEO_GRACE)
    return {"phase": phase, "seq": seq}


def _read_trace(data: bytes) -> list[list[Any]] | None:
    """The events in one gzipped piece, or None when it is not what the test page sends."""
    try:
        reader = zlib.decompressobj(wbits=31)
        text = reader.decompress(data, MAX_TRACE_JSON)
        events = json.loads(text) if reader.eof else None
    except (zlib.error, ValueError, RecursionError):
        return None
    fine = isinstance(events, list) and all(
        isinstance(e, list) and 2 <= len(e) <= 6 and e[0] in ("p", "o", "h", "x")
        and all(isinstance(v, (int, float)) and not isinstance(v, bool) and abs(v) < 1e7 for v in e[1:]) for e in events)
    return events if fine else None


@router.put("/sessions/{session_id}/trace/{phase}/{seq}")
def add_trace(
    session_id: SessionId,
    phase: PhaseIndex,
    seq: Sequence,
    data: Annotated[bytes, Body(media_type="application/gzip")],
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """What this student's mouse did on the shared board: [kind, ms into the phase, ...]."""
    member, group = _grouped(db, session_id, user)
    if len(data) > MAX_TRACE_BYTES or _read_trace(data) is None:
        raise HTTPException(status_code=422, detail="This is not a piece of the board's log.")
    if phase >= len(group.plan):
        raise HTTPException(status_code=422, detail="There is no such phase.")
    part = group.plan[phase]
    if part["kind"] not in ON_BOARD or not rules.starts(part) <= utc_now() <= rules.ends(part) + VIDEO_GRACE:
        raise _WrongState()
    known = db.scalar(select(func.count()).select_from(PeerTrace).where(
        PeerTrace.group_id == group.id, PeerTrace.slot == member.slot, PeerTrace.phase == phase))
    if known >= MAX_PIECES:
        raise HTTPException(status_code=422, detail="Too many pieces for this phase.")
    db.execute(pg_insert(PeerTrace).values(
        id="ptr_" + uuid.uuid4().hex, session_id=session_id, group_id=group.id, slot=member.slot, phase=phase, seq=seq, data=data,
    ).on_conflict_do_nothing())
    db.commit()
    return {"phase": phase, "seq": seq}


def _hear_piece(audio_id: str) -> None:
    if _transcribe(audio_id):
        _ask_moderator(audio_id)


def _transcribe(audio_id: str) -> bool:
    with SessionLocal() as db:
        audio = db.get(PeerAudio, audio_id)
        lang = db.scalar(select(PeerMember.lang).where(PeerMember.group_id == audio.group_id, PeerMember.slot == audio.slot))
    try:
        body = {"audio": base64.b64encode(_piece_path(audio).read_bytes()).decode(), "mimeType": "audio/webm", "lang": lang}
        text = integrity_post_sync("/integrity/peer/transcribe", body, timeout=30)["text"].replace("\x00", "").strip()
    except (IntegrityUnavailable, KeyError, AttributeError, OSError):
        text = None
    with SessionLocal() as db:
        audio = db.get(PeerAudio, audio_id, with_for_update=True)
        if audio.status != "done":  # the report may have asked for it too
            audio.status, audio.text = ("failed", None) if text is None else ("done", text)
            db.commit()
    return text is not None


def _texts(db: Session, group_id: str, slot: int) -> dict[int, str]:
    rows = db.scalars(
        select(PeerAudio)
        .where(PeerAudio.group_id == group_id, PeerAudio.slot == slot, PeerAudio.status == "done")
        .order_by(PeerAudio.phase, PeerAudio.seq)
    ).all()
    return {phase: " ".join(r.text for r in rows if r.phase == phase and r.text) for phase in {r.phase for r in rows}}


def _ask_moderator(audio_id: str) -> None:
    """After half of a teach or explain phase, or enough words, the AI writes one question for the next phase."""
    with SessionLocal() as db:
        audio = db.get(PeerAudio, audio_id)
        group = db.get(PeerGroup, audio.group_id, with_for_update=True)
        phase = group.plan[audio.phase]
        if phase["kind"] not in ("teach", "explain"):
            return
        after = group.plan[audio.phase + 1]
        key = rules.question_key(after["index"], audio.slot)
        half = rules.starts(phase) + (rules.ends(phase) - rules.starts(phase)) / 2
        transcript = _texts(db, group.id, audio.slot).get(audio.phase)
        enough = audio.received_at >= half or len((transcript or "").split()) >= ENOUGH_WORDS
        if not enough or utc_now() >= rules.starts(after) or key in group.questions or not transcript:
            return
        group.questions = {**group.questions, key: None}  # asked, no answer yet
        db.commit()
        challenge = group.challenges[rules.topic_of(phase, audio.slot)]
    try:
        body = {"kind": phase["kind"], "challenge": challenge, "transcript": transcript}
        question = integrity_post_sync("/integrity/peer/question", body, timeout=20)["question"]
    except (IntegrityUnavailable, KeyError):
        return
    if _is_text(question):
        with SessionLocal() as db:
            _keep_question(db, db.get(PeerGroup, group.id), after, audio.slot, question, early=True)


# ---- Reports ----


def _report_due(group: PeerGroup, now: datetime) -> bool:
    if now <= rules.ends(group.plan[-1]) + REPORT_AFTER:
        return False
    if group.report_status is None:
        return True
    wait = {"processing": REPORT_STUCK, "failed": REPORT_RETRY}.get(group.report_status)
    return wait is not None and now - group.report_at > wait


def _start_report(db: Session, group: PeerGroup) -> None:
    if not _report_due(group, utc_now()):
        return
    _claim_report(db, group)


def _claim_report(db: Session, group: PeerGroup, *, again: bool = False) -> bool:
    _lock(db, group)
    now = utc_now()
    due = _report_due(group, now) or (again and group.report_status in ("ready", "failed"))
    if due:
        group.report_status, group.report_at = "processing", now
    db.commit()
    if due:
        _later(_make_report, group.id, now)
    return due


def restart_report(db: Session, group_id: str) -> bool:
    """Makes a finished report again. False when it is running already or the test is not over."""
    group = db.get(PeerGroup, group_id)
    return group is not None and _claim_report(db, group, again=True)


def _retry_transcripts(group_id: str) -> None:
    with SessionLocal() as db:
        lost = db.scalars(select(PeerAudio.id).where(
            PeerAudio.group_id == group_id, PeerAudio.status.in_(("pending", "failed"))).order_by(PeerAudio.phase, PeerAudio.seq)).all()
    deadline = time.monotonic() + RETRY_SECONDS

    def again(audio_id: str) -> None:
        if time.monotonic() < deadline:
            _transcribe(audio_id)

    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(again, lost))


def _make_report(group_id: str, claimed: datetime) -> None:
    _retry_transcripts(group_id)
    with SessionLocal() as db:
        group = db.get(PeerGroup, group_id)
        slots = db.scalars(select(PeerMember.slot).where(PeerMember.group_id == group_id).order_by(PeerMember.slot)).all()
        students = [
            {"slot": slot, "parts": rules.build_parts(group.plan, slot, group.questions, _texts(db, group_id, slot))}
            for slot in slots
        ]
    try:
        reply = integrity_post_sync("/integrity/peer/report", {"challenges": group.challenges, "students": students}, timeout=180)
        reports = {item["slot"]: item["report"] for item in reply["reports"]}
        ready = all(isinstance(reports.get(slot), dict) for slot in slots)
    except (IntegrityUnavailable, KeyError, TypeError):
        reports, ready = {}, False
    with SessionLocal() as db:
        group = db.get(PeerGroup, group_id, with_for_update=True)
        if group.report_status != "processing" or group.report_at != claimed:
            return  # took too long, and another run has replaced this one
        members = db.scalars(select(PeerMember).where(PeerMember.group_id == group_id)).all()
        if ready:
            for member in members:
                member.report = reports[member.slot]
        # When a repeated run fails, the earlier reports stay in use.
        usable = all(member.report for member in members)
        group.report_status, group.report_at = "ready" if usable else "failed", utc_now()
        students_done = [member.user_id for member in members] if ready else []
        db.commit()
    from app.scoring import score_student  # it needs this module too

    for student_id in students_done:
        score_student(student_id, SessionLocal, integrity_post_sync)


def report_of(member: PeerMember, group: PeerGroup | None) -> dict[str, Any]:
    status = "none" if group is None else group.report_status or "processing"
    return {"status": status, "report": member.report if status == "ready" else None}


def pieces_of(db: Session, group: PeerGroup | None, slot: int | None) -> dict[str, list[dict[str, Any]]]:
    """What a reviewer can play of one student."""
    found: dict[str, list[dict[str, Any]]] = {"audio": [], "video": []}
    if group is None:
        return found
    for name, model in (("audio", PeerAudio), ("video", PeerVideo)):
        query = select(model).where(model.group_id == group.id, model.slot == slot).order_by(model.phase, model.seq)
        for piece in db.scalars(query).all():
            phase = group.plan[piece.phase]
            item = {"id": piece.id, "phase": piece.phase, "kind": phase["kind"], "round": phase["round"], "seq": piece.seq}
            found[name].append({**item, "text": piece.text} if name == "audio" else item)
    return found


@router.get("/sessions/{session_id}/report")
def own_report(session_id: SessionId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    member = _joined(db, session_id, user)[1]
    group = db.get(PeerGroup, member.group_id) if member.group_id else None
    if group is not None:
        _start_report(db, group)
        db.refresh(member)
    return report_of(member, group)


@router.get("/sessions/{session_id}/reports")
def all_reports(session_id: SessionId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"reviewer"})
    session = _find(db, session_id)
    groups = {g.id: g for g in db.scalars(select(PeerGroup).where(PeerGroup.session_id == session_id)).all()}
    for group in groups.values():
        _start_report(db, group)
    members = db.scalars(select(PeerMember).where(PeerMember.session_id == session_id)).all()
    students = []
    for member in members:
        group = groups.get(member.group_id)
        students.append({
            "candidateCode": _code_of(db, member),
            "group": group.number if group else None,
            "slot": member.slot,
            **report_of(member, group),
            **pieces_of(db, group, member.slot),
        })
    students.sort(key=lambda s: (s["group"] is None, s["group"] or 0, s["slot"] or 0, s["candidateCode"]))
    return {"session": _session_reply(session, len(members), False, utc_now()), "students": students}


@router.get("/sessions/{session_id}/board/{candidate_code}")
def board(session_id: SessionId, candidate_code: Annotated[str, PathParameter(min_length=1, max_length=20)],
          db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """The shared board of this student's pair, phase by phase, to play again."""
    require_type(user, {"reviewer"})
    member = db.scalar(select(PeerMember).join(User, User.id == PeerMember.user_id)
                       .where(PeerMember.session_id == session_id, User.candidate_code == candidate_code))
    if member is None or member.group_id is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    group = db.get(PeerGroup, member.group_id)
    codes = {m.slot: _code_of(db, m) for m in db.scalars(select(PeerMember).where(PeerMember.group_id == group.id)).all()}
    traces = db.scalars(select(PeerTrace).where(PeerTrace.group_id == group.id).order_by(PeerTrace.phase, PeerTrace.seq)).all()
    parts = []
    for phase in group.plan:
        pair = rules.pair_of(phase["round"], member.slot)
        events = [[codes[t.slot], *event] for t in traces if t.phase == phase["index"] and t.slot in pair for event in _read_trace(t.data) or []]
        if events:
            parts.append({
                "phase": phase["index"], "kind": phase["kind"], "round": phase["round"],
                "teacher": codes[rules.teacher_of(phase, member.slot)],
                "ms": int((rules.ends(phase) - rules.starts(phase)).total_seconds() * 1000),
                "card": _card(phase, member.slot, group.challenges),
                "events": sorted(events, key=lambda e: e[2]),
            })
    return {"parts": parts}


def _piece_reply(db: Session, user: User, model: type, piece_id: str, media_type: str) -> FileResponse:
    require_type(user, {"reviewer"})
    piece = db.get(model, piece_id)
    if piece is None or not _piece_path(piece).exists():
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return FileResponse(_piece_path(piece), media_type=media_type, headers={"Cache-Control": "no-store"})


@router.get("/audio/{audio_id}")
def audio_file(audio_id: AudioId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return _piece_reply(db, user, PeerAudio, audio_id, "audio/webm")


@router.get("/video/{video_id}")
def video_file(video_id: VideoId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return _piece_reply(db, user, PeerVideo, video_id, "video/webm")


def register(app) -> None:
    async def wrong_state(request: Request, exc: _WrongState):
        return api_error("WRONG_STATE", "The test is not running for you now.")

    app.add_exception_handler(_WrongState, wrong_state)
    app.include_router(router)
