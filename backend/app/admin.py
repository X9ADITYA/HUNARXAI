"""The admin panel: every student's tests, scores and recordings, for reviewers.

Students appear by candidate code only. A recheck repeats an AI assessment: it changes no score
and never replaces a person's decision.
"""
from collections import defaultdict
from datetime import datetime, timedelta
from threading import Lock
from typing import Annotated, Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from fastapi import Path as PathParameter
from fastapi.responses import FileResponse
from fastapi.routing import APIRoute
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import peer
from app.auth import get_current_user
from app.clock import utc_now
from app.db import SessionLocal, get_db
from app.errors import api_error
from app.badges import actions_done, test_state
from app.hiring import LiveTestId
from app.integrity_client import IntegrityUnavailable, integrity_post_sync
from app.live_test import recording_path, review_recording_and_log
from app.models import Answer, Attempt, LiveTest, PeerGroup, PeerMember, PeerSession, Score, StudentAnalysis, User
from app.permissions import require_type
from app.results import discussions, report_score, step_results, test_score

RECHECK_AFTER = timedelta(minutes=10)  # a check still running after this has been lost

_checking: set[str] = set()  # rechecks running now, so that a second click starts nothing
_checking_lock = Lock()

CandidateCode = Annotated[str, PathParameter(min_length=1, max_length=20)]


class _NotStored(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def run(request):
            reply = await handler(request)
            reply.headers["Cache-Control"] = "no-store"
            return reply

        return run


router = APIRouter(prefix="/api/admin", route_class=_NotStored)


def reviewer(user: User = Depends(get_current_user)) -> User:
    require_type(user, {"reviewer"})
    return user


def _iso(value: datetime | None) -> str | None:
    return peer._iso(value) if value else None


def _student(db: Session, candidate_code: str) -> User:
    student = db.scalar(select(User).where(User.type == "student", User.candidate_code == candidate_code))
    if student is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return student


def _passed(test) -> bool:
    return test_state([test]) == "passed"


@router.get("/students")
def students(db: Session = Depends(get_db), user: User = Depends(reviewer)):
    """One query per table; the rows are counted here."""
    counts: dict[str, dict[str, int]] = defaultdict(lambda: dict.fromkeys(("attempts", "liveTests", "peerSessions", "passed", "needsReview"), 0))
    active: dict[str, datetime] = {}

    def seen(user_id: str, *times: datetime | None) -> None:
        for at in times:
            if at is not None:
                active[user_id] = max(at, active.get(user_id, at))

    for row in db.execute(select(Attempt.user_id, Attempt.status, Attempt.server_now)):
        mine = counts[row.user_id]
        mine["attempts"] += 1
        mine["passed"] += row.status == "passed"
        mine["needsReview"] += row.status == "under_review"
        seen(row.user_id, row.server_now)
    for user_id, at in db.execute(
        select(Attempt.user_id, func.max(Answer.saved_at)).join(Answer, Answer.attempt_id == Attempt.id).group_by(Attempt.user_id)
    ):
        seen(user_id, at)
    # Not the whole row: the log and the private data of a test are large.
    for row in db.execute(select(LiveTest.user_id, LiveTest.steps, LiveTest.review_status, LiveTest.created_at, LiveTest.finished_at)):
        mine = counts[row.user_id]
        mine["liveTests"] += 1
        mine["passed"] += _passed(row)
        mine["needsReview"] += row.review_status == "needs_review"
        seen(row.user_id, row.created_at, row.finished_at)
    for row in db.execute(select(PeerMember.user_id, PeerMember.joined_at, PeerMember.last_seen_at)):
        counts[row.user_id]["peerSessions"] += 1
        seen(row.user_id, row.joined_at, row.last_seen_at)

    people = db.execute(select(User.id, User.candidate_code).where(
        User.type == "student", User.candidate_code.is_not(None)).order_by(User.candidate_code)).all()
    scores = dict(db.execute(select(StudentAnalysis.user_id, StudentAnalysis.score)).all())
    return {"students": [
        {"candidateCode": code, **counts[user_id], "analysed": user_id in scores, "score": scores.get(user_id), "lastActiveAt": _iso(active.get(user_id))} for user_id, code in people
    ]}


def _attempt_reply(attempt: Attempt, score: Score | None) -> dict[str, Any]:
    return {
        "id": attempt.id, "roleId": attempt.role_id, "number": attempt.number, "status": attempt.status,
        "startedAt": _iso(attempt.server_now),  # set once, when the attempt is made
        "total": score.total if score else None,
        "breakdown": score.breakdown if score else [],
    }


def _live_test_reply(test: LiveTest) -> dict[str, Any]:
    results = step_results(test)
    return {
        "id": test.id, "testId": test.test_id, "createdAt": _iso(test.created_at), "finishedAt": _iso(test.finished_at),
        "done": actions_done(test), "of": len(results), "passed": _passed(test),
        "score": test_score(test) if test.finished_at else None,
        "reviewStatus": test.review_status, "aiReviewed": bool(test.ai_reviewed),
        "flags": test.flags or [], "reviewNote": test.review_note,
        "results": results, "hasRecording": recording_path(test.id).exists(),
    }


def _peer_reply(db: Session, member: PeerMember, session: PeerSession) -> dict[str, Any]:
    group = db.get(PeerGroup, member.group_id) if member.group_id else None
    if group is not None:
        peer._start_report(db, group)
        db.refresh(member)
    return {
        "sessionId": session.id, "track": session.track, "startsAt": _iso(session.starts_at), "pace": session.pace,
        "score": report_score(member.report),
        **peer.report_of(member, group), **peer.pieces_of(db, group, member.slot),
    }


@router.get("/students/{candidate_code}")
def student_detail(candidate_code: CandidateCode, db: Session = Depends(get_db), user: User = Depends(reviewer)):
    """Newest first."""
    student = _student(db, candidate_code)
    attempts = db.execute(
        select(Attempt, Score).outerjoin(Score, Score.attempt_id == Attempt.id)
        .where(Attempt.user_id == student.id).order_by(Attempt.server_now.desc())
    ).all()
    tests = db.scalars(select(LiveTest).where(LiveTest.user_id == student.id).order_by(LiveTest.created_at.desc())).all()
    joined = db.execute(
        select(PeerMember, PeerSession).join(PeerSession, PeerSession.id == PeerMember.session_id)
        .where(PeerMember.user_id == student.id).order_by(PeerSession.starts_at.desc())
    ).all()
    return {
        "candidateCode": student.candidate_code,
        "analysis": _analysis_reply(db.get(StudentAnalysis, student.id)),
        "attempts": [_attempt_reply(attempt, score) for attempt, score in attempts],
        "liveTests": [_live_test_reply(test) for test in tests],
        "peer": [_peer_reply(db, member, session) for member, session in joined],
    }


def _analysis_reply(row: StudentAnalysis | None) -> dict[str, Any] | None:
    return row and {"score": row.score, "at": _iso(row.created_at), **row.analysis}


@router.post("/students/{candidate_code}/analysis")
def analyse(candidate_code: CandidateCode, db: Session = Depends(get_db), user: User = Depends(reviewer)):
    """Scores one student over their best result in each test; the AI writes what stands out.

    The AI gets results only: no name, no code, no recording and no flag.
    """
    student_id = _student(db, candidate_code).id
    best: dict[str, LiveTest] = {}
    for test in db.scalars(select(LiveTest).where(LiveTest.user_id == student_id, LiveTest.finished_at.is_not(None))).all():
        if test.review_status != "confirmed" and (test.test_id not in best or test_score(test) > test_score(best[test.test_id])):
            best[test.test_id] = test
    talks = [(session.track, member.report) for member, session, _ in discussions(db, student_id) if report_score(member.report) is not None]
    talks = sorted(talks, key=lambda talk: report_score(talk[1]), reverse=True)[:1]
    tests = [{"name": name, "score": test_score(test), "steps": [
        {"task": step["prompt"]["en"], "done": step["passed"], "seconds": step["seconds"], "repeats": step["repeats"]}
        for step in step_results(test)]} for name, test in sorted(best.items())]
    said = [{"subjects": track, "score": report_score(report), "skills": {s["id"]: s["percent"] for s in report["skills"]},
             "topics": [{"title": t["title"]["en"], "part": t["kind"], "points": [{"text": p["text"], "result": p["result"]} for p in t["points"]]}
                        for t in report.get("topics", [])]} for track, report in talks]
    scores = [item["score"] for item in tests + said]
    if not scores:
        return api_error("WRONG_STATE", "This student has no finished test to analyse yet.")
    db.commit()  # nothing is held while the AI writes
    try:
        written = integrity_post_sync("/integrity/student/analysis", {"tests": tests, "discussions": said}, timeout=70)
        analysis = {"aiReviewed": written["aiReviewed"] is True, "summary": str(written["summary"]),
                    "strengths": [str(s) for s in written["strengths"]], "toPractise": [str(s) for s in written["toPractise"]],
                    "basedOn": [{"name": item["name"], "score": item["score"]} for item in tests]
                    + [{"name": "discussion", "score": item["score"]} for item in said]}
    except (IntegrityUnavailable, KeyError, TypeError):
        return api_error("RUNNER_BUSY", "The AI analysis is unavailable. Try again.")
    row = db.get(StudentAnalysis, student_id) or StudentAnalysis(user_id=student_id)
    row.score, row.analysis, row.created_at = round(sum(scores) / len(scores)), analysis, utc_now()
    db.add(row)
    db.commit()
    return _analysis_reply(row)


@router.get("/live-tests/{live_test_id}/recording")
def recording(live_test_id: LiveTestId, db: Session = Depends(get_db), user: User = Depends(reviewer)):
    path = recording_path(live_test_id)
    if db.get(LiveTest, live_test_id) is None or not path.exists():
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return FileResponse(path, media_type="video/webm")  # answers Range requests, so seeking works


def _may_recheck(test: LiveTest) -> bool:
    if test.review_status == "processing":
        return test.finished_at is not None and utc_now() - test.finished_at > RECHECK_AFTER
    return test.review_status in ("clear", "needs_review")


def _check_again(live_test_id: str, before: tuple) -> None:
    try:
        review_recording_and_log(live_test_id)
        with SessionLocal() as db:
            test = db.get(LiveTest, live_test_id, with_for_update=True)
            failed = [flag["code"] for flag in test.flags or []] == ["NOT_CHECKED"]
            if failed and test.review_status == "needs_review" and before[0] != "processing":
                test.review_status, test.flags, test.ai_reviewed = before  # a check that did not run changes nothing
                db.commit()
    finally:
        with _checking_lock:
            _checking.discard(live_test_id)


@router.post("/live-tests/{live_test_id}/recheck")
def recheck_live_test(live_test_id: LiveTestId, background: BackgroundTasks, db: Session = Depends(get_db), user: User = Depends(reviewer)):
    test = db.get(LiveTest, live_test_id, with_for_update=True)
    if test is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    if not _may_recheck(test):
        return api_error("WRONG_STATE", "This test cannot be checked again now.")
    with _checking_lock:
        if test.id in _checking:
            return api_error("WRONG_STATE", "The check is already running.")
        _checking.add(test.id)
    before = (test.review_status, test.flags, test.ai_reviewed)
    test.review_status = "processing"
    db.commit()
    background.add_task(_check_again, test.id, before)
    return {"id": test.id, "status": test.review_status}


@router.post("/peer-sessions/{session_id}/students/{candidate_code}/recheck")
def recheck_peer(session_id: peer.SessionId, candidate_code: CandidateCode, db: Session = Depends(get_db), user: User = Depends(reviewer)):
    member = peer._membership(db, session_id, _student(db, candidate_code))
    if member is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    if member.group_id is None or not peer.restart_report(db, member.group_id):
        return api_error("WRONG_STATE", "There is no finished report to make again.")
    return {"status": "processing"}


def register(app) -> None:
    app.include_router(router)
