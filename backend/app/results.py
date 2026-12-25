"""Scores a student and a reviewer can see: live code tests and group discussions."""
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import peer
from app import peer_plan as rules
from app.auth import get_current_user
from app.badges import COUNTS, WAITING, actions_done
from app.clock import utc_now
from app.db import get_db
from app.models import LiveTest, PeerGroup, PeerMember, PeerSession, User
from app.permissions import require_type

router = APIRouter(prefix="/api/results")
PASS_MARK = 3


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
    """Finishing one with enough speech to judge is what counts, not the percent."""
    waiting = False
    for member, _, group in discussions(db, student_id):
        if report_score(member.report) is not None:
            return "passed"
        waiting = waiting or group.report_status in (None, "processing", "failed")
    return "checking" if waiting else "not_passed"


def _iso(value: datetime | None) -> str | None:
    return peer._iso(value) if value else None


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
        } for test in tests],
        "discussions": talks,
    }


def register(app) -> None:
    app.include_router(router)
