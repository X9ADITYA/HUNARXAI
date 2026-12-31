import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Index, Integer, LargeBinary, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.clock import utc_now


def uuid_value() -> uuid.UUID:
    return uuid.uuid4()


class User(Base):
    __tablename__ = "users"
    __table_args__ = {"schema": "app"}

    id: Mapped[str] = mapped_column(String, primary_key=True)
    type: Mapped[str] = mapped_column(String, nullable=False)
    candidate_code: Mapped[str | None] = mapped_column(String, nullable=True)


class Role(Base):
    __tablename__ = "roles"
    __table_args__ = {"schema": "app"}
    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False)


class Job(Base):
    __tablename__ = "jobs"
    __table_args__ = {"schema": "app"}
    id: Mapped[str] = mapped_column(String, primary_key=True)
    title: Mapped[str] = mapped_column(String, nullable=False)
    company: Mapped[str] = mapped_column(String, nullable=False)
    role_id: Mapped[str | None] = mapped_column(ForeignKey("app.roles.id"), nullable=True)
    employer_id: Mapped[str | None] = mapped_column(ForeignKey("app.users.id"), nullable=True)
    keywords: Mapped[list[Any]] = mapped_column(JSON, nullable=False, default=list)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    tests: Mapped[list[Any] | None] = mapped_column(JSON, nullable=True)  # ids of the badges required
    location: Mapped[str | None] = mapped_column(String, nullable=True)
    work_type: Mapped[str | None] = mapped_column(String, nullable=True)
    pay: Mapped[str | None] = mapped_column(String, nullable=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Lesson(Base):
    __tablename__ = "lessons"
    __table_args__ = {"schema": "app"}
    id: Mapped[str] = mapped_column(String, primary_key=True)
    role_id: Mapped[str] = mapped_column(ForeignKey("app.roles.id"), nullable=False)
    title: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    body: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    practice: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)


class Attempt(Base):
    __tablename__ = "attempts"
    __table_args__ = (
        UniqueConstraint("role_id", "number", "user_id", name="uq_attempt_user_role_number"),
        {"schema": "app"},
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("app.users.id"), nullable=False)
    role_id: Mapped[str] = mapped_column(ForeignKey("app.roles.id"), nullable=False)
    number: Mapped[int] = mapped_column(Integer, nullable=False)
    attempts_left: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String, nullable=False)
    lang: Mapped[str] = mapped_column(String, nullable=False)
    seed: Mapped[str] = mapped_column(Text, nullable=False)
    levels_private: Mapped[list[Any] | None] = mapped_column(JSON, nullable=True)
    current_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    server_now: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class AttemptLevel(Base):
    __tablename__ = "attempt_levels"
    __table_args__ = {"schema": "app"}
    id: Mapped[str] = mapped_column(String, primary_key=True)
    attempt_id: Mapped[str] = mapped_column(ForeignKey("app.attempts.id"), nullable=False)
    number: Mapped[int] = mapped_column(Integer, nullable=False)
    public: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    private: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=20)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Answer(Base):
    __tablename__ = "answers"
    __table_args__ = (
        UniqueConstraint("attempt_id", "question_id", name="uq_answer_attempt_question"),
        {"schema": "app"},
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    attempt_id: Mapped[str] = mapped_column(ForeignKey("app.attempts.id"), nullable=False)
    question_id: Mapped[str] = mapped_column(String, nullable=False)
    value: Mapped[str] = mapped_column(Text, nullable=False)
    revision: Mapped[int] = mapped_column(Integer, nullable=False)
    saved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (
        UniqueConstraint("attempt_id", "client_id", name="uq_event_attempt_client"),
        {"schema": "app"},
    )
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid_value)
    attempt_id: Mapped[str] = mapped_column(ForeignKey("app.attempts.id"), nullable=False)
    client_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    type: Mapped[str] = mapped_column(String, nullable=False)
    phone_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    details: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    snapshot_id: Mapped[str | None] = mapped_column(String, nullable=True)


class Snapshot(Base):
    __tablename__ = "snapshots"
    __table_args__ = {"schema": "app"}
    id: Mapped[str] = mapped_column(String, primary_key=True)
    attempt_id: Mapped[str] = mapped_column(ForeignKey("app.attempts.id"), nullable=False)
    content: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)


class Viva(Base):
    __tablename__ = "vivas"
    __table_args__ = {"schema": "app"}
    id: Mapped[str] = mapped_column(String, primary_key=True)
    attempt_id: Mapped[str] = mapped_column(ForeignKey("app.attempts.id"), unique=True, nullable=False)
    status: Mapped[str] = mapped_column(String, nullable=False)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    questions: Mapped[list[Any] | None] = mapped_column(JSON, nullable=True)
    change: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    private: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    change_code: Mapped[str | None] = mapped_column(Text, nullable=True)
    change_client_id: Mapped[str | None] = mapped_column(String, nullable=True)
    change_response: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    realtime_token_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class VivaAnswer(Base):
    __tablename__ = "viva_answers"
    __table_args__ = (
        UniqueConstraint("viva_id", "question_id", name="uq_viva_question"),
        UniqueConstraint("viva_id", "client_id", name="uq_viva_client"),
        {"schema": "app"},
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    viva_id: Mapped[str] = mapped_column(ForeignKey("app.vivas.id"), nullable=False)
    client_id: Mapped[str] = mapped_column(String, nullable=False)
    question_id: Mapped[str] = mapped_column(String, nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    mode: Mapped[str] = mapped_column(String, nullable=False)


class Score(Base):
    __tablename__ = "scores"
    __table_args__ = {"schema": "app"}
    id: Mapped[str] = mapped_column(String, primary_key=True)
    attempt_id: Mapped[str] = mapped_column(ForeignKey("app.attempts.id"), unique=True, nullable=False)
    total: Mapped[int] = mapped_column(Integer, nullable=False)
    breakdown: Mapped[list[Any]] = mapped_column(JSON, nullable=False)
    question_scores: Mapped[list[Any]] = mapped_column(JSON, nullable=False)
    feedback: Mapped[list[Any]] = mapped_column(JSON, nullable=False)
    reason: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    change_passed: Mapped[bool] = mapped_column(Boolean, nullable=False)


class Flag(Base):
    __tablename__ = "flags"
    __table_args__ = {"schema": "app"}
    id: Mapped[str] = mapped_column(String, primary_key=True)
    attempt_id: Mapped[str] = mapped_column(ForeignKey("app.attempts.id"), nullable=False)
    code: Mapped[str] = mapped_column(String, nullable=False)
    severity: Mapped[str] = mapped_column(String, nullable=False)
    reason: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    evidence: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)


class Review(Base):
    __tablename__ = "reviews"
    __table_args__ = {"schema": "app"}
    id: Mapped[str] = mapped_column(String, primary_key=True)
    attempt_id: Mapped[str] = mapped_column(ForeignKey("app.attempts.id"), unique=True, nullable=False)
    status: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class ReviewDecision(Base):
    __tablename__ = "review_decisions"
    __table_args__ = {"schema": "app"}
    id: Mapped[str] = mapped_column(String, primary_key=True)
    review_id: Mapped[str] = mapped_column(ForeignKey("app.reviews.id"), nullable=False)
    reviewer_id: Mapped[str] = mapped_column(ForeignKey("app.users.id"), nullable=False)
    decision: Mapped[str] = mapped_column(String, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    old_status: Mapped[str] = mapped_column(String, nullable=False)
    new_status: Mapped[str] = mapped_column(String, nullable=False)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class Application(Base):
    __tablename__ = "applications"
    __table_args__ = (
        UniqueConstraint("student_id", "job_id", name="uq_application_student_job"),
        {"schema": "app"},
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    student_id: Mapped[str] = mapped_column(ForeignKey("app.users.id"), nullable=False)
    job_id: Mapped[str] = mapped_column(ForeignKey("app.jobs.id"), nullable=False)
    attempt_id: Mapped[str] = mapped_column(ForeignKey("app.attempts.id"), nullable=False)


class Invite(Base):
    __tablename__ = "invites"
    __table_args__ = (
        UniqueConstraint("job_id", "candidate_code", name="uq_invite_job_candidate"),
        {"schema": "app"},
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    job_id: Mapped[str] = mapped_column(ForeignKey("app.jobs.id"), nullable=False)
    candidate_code: Mapped[str] = mapped_column(String, nullable=False)
    employer_id: Mapped[str] = mapped_column(ForeignKey("app.users.id"), nullable=False)
    status: Mapped[str] = mapped_column(String, nullable=False)
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    outcome: Mapped[str | None] = mapped_column(String, nullable=True)
    outcome_reason: Mapped[str | None] = mapped_column(Text, nullable=True)


class IdentityView(Base):
    __tablename__ = "identity_views"
    __table_args__ = {"schema": "app"}
    id: Mapped[str] = mapped_column(String, primary_key=True)
    invite_id: Mapped[str] = mapped_column(ForeignKey("app.invites.id"), nullable=False)
    employer_id: Mapped[str] = mapped_column(ForeignKey("app.users.id"), nullable=False)
    viewed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class TasksQueue(Base):
    __tablename__ = "tasks_queue"
    __table_args__ = {"schema": "app"}
    id: Mapped[str] = mapped_column(String, primary_key=True)
    type: Mapped[str] = mapped_column(String, nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    status: Mapped[str] = mapped_column(String, nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    available_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    locked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_error: Mapped[str | None] = mapped_column(String, nullable=True)


class LevelSubmission(Base):
    __tablename__ = "level_submissions"
    __table_args__ = (
        UniqueConstraint("attempt_id", "level_number", "client_id", name="uq_level_submission"),
        {"schema": "app"},
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    attempt_id: Mapped[str] = mapped_column(ForeignKey("app.attempts.id"), nullable=False)
    level_number: Mapped[int] = mapped_column(Integer, nullable=False)
    client_id: Mapped[str] = mapped_column(String, nullable=False)
    answers: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    response: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)


class LateAnswer(Base):
    __tablename__ = "late_answers"
    __table_args__ = (
        UniqueConstraint("attempt_id", "level_number", "client_id", name="uq_late_answer_client"),
        {"schema": "app"},
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    attempt_id: Mapped[str] = mapped_column(ForeignKey("app.attempts.id"), nullable=False)
    level_number: Mapped[int] = mapped_column(Integer, nullable=False)
    client_id: Mapped[str] = mapped_column(String, nullable=False)
    accepted_answers: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    answers: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    response: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)


class RunThrottle(Base):
    __tablename__ = "run_throttle"
    __table_args__ = (
        UniqueConstraint("user_id", name="uq_run_throttle_user"),
        {"schema": "app"},
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("app.users.id"), nullable=False)
    last_run_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class LoginThrottle(Base):
    __tablename__ = "login_throttles"
    __table_args__ = {"schema": "app"}

    client_key: Mapped[str] = mapped_column(String, primary_key=True)
    window_started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False)


class WorkerHeartbeat(Base):
    __tablename__ = "worker_heartbeats"
    __table_args__ = {"schema": "app"}

    id: Mapped[str] = mapped_column(String, primary_key=True)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)



class LiveTest(Base):
    __tablename__ = "live_tests"
    __table_args__ = {"schema": "app"}
    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("app.users.id"), nullable=False)
    lang: Mapped[str] = mapped_column(String, nullable=False)
    public: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    private: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    steps: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    events: Mapped[list[Any]] = mapped_column(JSON, nullable=False, default=list)
    voice_tokens: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    recording_chunks: Mapped[int | None] = mapped_column(Integer, nullable=True)
    recording_missing: Mapped[int | None] = mapped_column(Integer, nullable=True)
    test_id: Mapped[str | None] = mapped_column(String, nullable=True)
    review_status: Mapped[str | None] = mapped_column(String, nullable=True)
    flags: Mapped[list[Any] | None] = mapped_column(JSON, nullable=True)
    ai_reviewed: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    reviewer_id: Mapped[str | None] = mapped_column(String, nullable=True)
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True)


class LiveApplication(Base):
    __tablename__ = "live_applications"
    __table_args__ = (
        UniqueConstraint("job_id", "student_id", name="uq_live_application"),
        {"schema": "app"},
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    job_id: Mapped[str] = mapped_column(ForeignKey("app.jobs.id"), nullable=False)
    student_id: Mapped[str] = mapped_column(ForeignKey("app.users.id"), nullable=False)
    stage: Mapped[str | None] = mapped_column(String, nullable=True)  # None is new; shortlisted, passed_over
    note: Mapped[str | None] = mapped_column(Text, nullable=True)  # only the employer sees it
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)  # by the employer


class StudentAnalysis(Base):
    """The latest AI analysis of one student's tests, asked for by a reviewer."""
    __tablename__ = "student_analyses"
    __table_args__ = {"schema": "app"}
    user_id: Mapped[str] = mapped_column(ForeignKey("app.users.id"), primary_key=True)
    score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    analysis: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)


class TeachSession(Base):
    """One time a student taught the AI. The camera recording is a file."""
    __tablename__ = "teach_sessions"
    __table_args__ = {"schema": "app"}
    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("app.users.id"), nullable=False)
    topic_id: Mapped[str] = mapped_column(String, nullable=False)
    lang: Mapped[str] = mapped_column(String, nullable=False)
    status: Mapped[str] = mapped_column(String, nullable=False, default="open")
    steps: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    events: Mapped[list[Any]] = mapped_column(JSON, nullable=False, default=list)
    report: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)


class PeerSession(Base):
    __tablename__ = "peer_sessions"
    __table_args__ = (
        UniqueConstraint("starts_at", "track", name="uq_peer_session_slot"),
        UniqueConstraint("room_code", name="uq_peer_session_room"),
        {"schema": "app"},
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    track: Mapped[str] = mapped_column(String, nullable=False)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    pace: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    challenges: Mapped[list[Any] | None] = mapped_column(JSON, nullable=True)
    preparing_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    forming_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    formed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    room_code: Mapped[str | None] = mapped_column(String, nullable=True)  # only a room that two friends start themselves
    over_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)  # known once such a room runs


class PeerGroup(Base):
    __tablename__ = "peer_groups"
    __table_args__ = (
        UniqueConstraint("session_id", "number", name="uq_peer_group_number"),
        {"schema": "app"},
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    session_id: Mapped[str] = mapped_column(ForeignKey("app.peer_sessions.id"), nullable=False)
    number: Mapped[int] = mapped_column(Integer, nullable=False)
    plan: Mapped[list[Any]] = mapped_column(JSON, nullable=False)
    challenges: Mapped[list[Any]] = mapped_column(JSON, nullable=False)
    questions: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    report_status: Mapped[str | None] = mapped_column(String, nullable=True)
    report_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class PeerMember(Base):
    __tablename__ = "peer_members"
    __table_args__ = (
        UniqueConstraint("session_id", "user_id", name="uq_peer_member"),
        UniqueConstraint("group_id", "slot", name="uq_peer_member_slot"),
        {"schema": "app"},
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    session_id: Mapped[str] = mapped_column(ForeignKey("app.peer_sessions.id"), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("app.users.id"), nullable=False)
    lang: Mapped[str] = mapped_column(String, nullable=False)
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    checked_in_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    group_id: Mapped[str | None] = mapped_column(ForeignKey("app.peer_groups.id"), nullable=True)
    slot: Mapped[int | None] = mapped_column(Integer, nullable=True)
    report: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)


class PeerSignal(Base):
    __tablename__ = "peer_signals"
    __table_args__ = (
        Index("ix_peer_signals_inbox", "group_id", "round", "to_slot", "id"),
        {"schema": "app"},
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    group_id: Mapped[str] = mapped_column(ForeignKey("app.peer_groups.id"), nullable=False)
    round: Mapped[int] = mapped_column(Integer, nullable=False)
    to_slot: Mapped[int] = mapped_column(Integer, nullable=False)
    kind: Mapped[str] = mapped_column(String, nullable=False)
    data: Mapped[str] = mapped_column(Text, nullable=False)


class PeerAudio(Base):
    __tablename__ = "peer_audio"
    __table_args__ = (
        UniqueConstraint("group_id", "slot", "phase", "seq", name="uq_peer_audio_piece"),
        {"schema": "app"},
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    session_id: Mapped[str] = mapped_column(ForeignKey("app.peer_sessions.id"), nullable=False)
    group_id: Mapped[str] = mapped_column(ForeignKey("app.peer_groups.id"), nullable=False)
    slot: Mapped[int] = mapped_column(Integer, nullable=False)
    phase: Mapped[int] = mapped_column(Integer, nullable=False)
    seq: Mapped[int] = mapped_column(Integer, nullable=False)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    # kept (not transcribed), pending, done or failed
    status: Mapped[str] = mapped_column(String, nullable=False)
    text: Mapped[str | None] = mapped_column(Text, nullable=True)


class PeerVideo(Base):
    __tablename__ = "peer_videos"
    __table_args__ = (
        UniqueConstraint("group_id", "slot", "phase", "seq", name="uq_peer_video_piece"),
        {"schema": "app"},
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    session_id: Mapped[str] = mapped_column(ForeignKey("app.peer_sessions.id"), nullable=False)
    group_id: Mapped[str] = mapped_column(ForeignKey("app.peer_groups.id"), nullable=False)
    slot: Mapped[int] = mapped_column(Integer, nullable=False)
    phase: Mapped[int] = mapped_column(Integer, nullable=False)
    seq: Mapped[int] = mapped_column(Integer, nullable=False)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    bytes: Mapped[int] = mapped_column(Integer, nullable=False)


class PeerTrace(Base):
    """One student's mouse moves and highlights on the shared board, as gzipped JSON."""
    __tablename__ = "peer_traces"
    __table_args__ = (
        UniqueConstraint("group_id", "slot", "phase", "seq", name="uq_peer_trace_piece"),
        {"schema": "app"},
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    session_id: Mapped[str] = mapped_column(ForeignKey("app.peer_sessions.id"), nullable=False)
    group_id: Mapped[str] = mapped_column(ForeignKey("app.peer_groups.id"), nullable=False)
    slot: Mapped[int] = mapped_column(Integer, nullable=False)
    phase: Mapped[int] = mapped_column(Integer, nullable=False)
    seq: Mapped[int] = mapped_column(Integer, nullable=False)
    data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
