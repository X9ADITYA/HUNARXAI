"""Scores a student and a reviewer can see: live code tests and group discussions."""
from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi import Path as PathParameter
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import peer, teach
from app import peer_plan as rules
from app.auth import get_current_user
from app.badges import APPROVED, COUNTS, REQUESTED, WAITING, actions_done
from app.clock import utc_now
from app.db import get_db
from app.errors import api_error
from app.live_test import recording_path
from app.models import LiveTest, PeerGroup, PeerMember, PeerSession, StudentAnalysis, User
from app.permissions import require_type
from app.replay import replay_of

router = APIRouter(prefix="/api/results")
PASS_MARK = 3
LiveTestId = Annotated[str, PathParameter(pattern=r"^live_[0-9a-f]{32}$")]


def test_score(test: LiveTest) -> int:
    """Percent of the actions done in time."""
    steps = len(test.public["steps"])
    return round(100 * actions_done(test) / steps) if steps else 0


def report_score(report: dict[str, Any] | None) -> int | None:
    """The average of the skills the AI could judge."""
    found = [skill["percent"] for skill in (report or {}).get("skills", []) if skill.get("percent") is not None]
    return round(sum(found) / len(found)) if found else None


def step_results(test: LiveTest) -> list[dict[str, Any]]:
    found = []
    for step in test.public["steps"]:
        state = test.steps.get(step["id"], {})
        found.append({"id": step["id"], "prompt": step["prompt"], "passed": bool(state.get("passed")),
                      "seconds": state.get("seconds"), "repeats": max(state.get("opens", 1) - 1, 0)})
    return found


def _state(test: LiveTest) -> str:
    if test.finished_at is None:
        return "unfinished"
    if test.review_status in (APPROVED, REQUESTED):
        return "passed" if test.review_status == APPROVED else "checking"
    if actions_done(test) < PASS_MARK:
        return "not_passed"
    return "passed" if test.review_status in COUNTS else "checking" if test.review_status in WAITING else "not_counted"


def discussions(db: Session, student_id: str) -> list[tuple[PeerMember, PeerSession, PeerGroup]]:
    """The group discussions this student was in and that are over, newest first."""
    now = utc_now()
    rows = db.execute(
        select(PeerMember, PeerSession, PeerGroup).join(PeerSession, PeerSession.id == PeerMember.session_id)
        .join(PeerGroup, PeerGroup.id == PeerMember.group_id)
        .where(PeerMember.user_id == student_id).order_by(PeerSession.starts_at.desc())).all()
    return [(member, session, group) for member, session, group in rows if rules.ends(group.plan[-1]) <= now]


def discussion_state(db: Session, student_id: str) -> str:
    """The Teach the AI badge: a finished lesson, or a group discussion with enough speech to judge. Never the percent."""
    if teach.has_taught(db, student_id):
        return "passed"
    waiting = False
    for member, _, group in discussions(db, student_id):
        if report_score(member.report) is not None:
            return "passed"
        waiting = waiting or group.report_status in (None, "processing", "failed")
    return "checking" if waiting else "not_passed"


def _iso(value: datetime | None) -> str | None:
    return peer._iso(value) if value else None


def analysis_reply(row: StudentAnalysis | None) -> dict[str, Any] | None:
    return row and {"score": row.score, "at": _iso(row.created_at), **row.analysis}


def _may_ask(test: LiveTest) -> bool:
    """Once for each try: a person's answer changes the status for good."""
    return test.finished_at is not None and test.review_status in COUNTS and actions_done(test) < PASS_MARK


def _own_finished(db: Session, live_test_id: str, user: User, *, lock: bool = False) -> LiveTest:
    require_type(user, {"student"})
    test = db.get(LiveTest, live_test_id, with_for_update=lock)
    if test is None or test.user_id != user.id or test.finished_at is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return test


@router.post("/live-tests/{live_test_id}/ask-review")
def ask_review(live_test_id: LiveTestId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """The student asks a person to look at a test that was not passed. The score never changes."""
    test = _own_finished(db, live_test_id, user, lock=True)
    if not _may_ask(test):
        return api_error("WRONG_STATE", "A review cannot be asked for this test.")
    test.review_status = REQUESTED
    db.commit()
    return {"id": test.id, "reviewStatus": test.review_status}


@router.get("/live-tests/{live_test_id}/replay")
def own_replay(live_test_id: LiveTestId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return replay_of(_own_finished(db, live_test_id, user))


@router.get("/live-tests/{live_test_id}/recording")
def own_recording(live_test_id: LiveTestId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    path = recording_path(_own_finished(db, live_test_id, user).id)
    if not path.exists():
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return FileResponse(path, media_type="video/webm", headers={"Cache-Control": "no-store"})


@router.get("")
def own_results(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Every test of the signed-in student with its score, newest first."""
    require_type(user, {"student"})
    tests = db.scalars(select(LiveTest).where(LiveTest.user_id == user.id).order_by(LiveTest.created_at.desc())).all()
    talks = []
    for member, session, group in discussions(db, user.id):
        peer._start_report(db, group)
        db.refresh(member)
        talks.append({"sessionId": session.id, "track": session.track, "subjects": rules.SUBJECTS[session.track],
                      "takenAt": _iso(session.starts_at), "status": peer.report_of(member, group)["status"],
                      "score": report_score(member.report)})
    return {
        "liveTests": [{
            "id": test.id, "testId": test.test_id, "takenAt": _iso(test.created_at), "state": _state(test),
            "score": test_score(test) if test.finished_at else None, "done": actions_done(test), "of": len(test.public["steps"]),
            "results": step_results(test) if test.finished_at else [],
            "reviewStatus": test.review_status, "reviewNote": test.review_note, "mayAskReview": _may_ask(test),
            "hasRecording": recording_path(test.id).exists(),
        } for test in tests],
        "discussions": talks,
        "analysis": analysis_reply(db.get(StudentAnalysis, user.id)),
    }


def register(app) -> None:
    app.include_router(router)
