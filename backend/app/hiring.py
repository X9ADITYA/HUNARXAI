"""Jobs that require live tests, applying with passed tests, and the human review.

Employers never see a name, a recording or a flag here. A flag never rejects
anyone: only a reviewer's decision can stop a test from counting.
"""
import uuid
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi import Path as PathParameter
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.clock import utc_now
from app.db import get_db
from app.errors import api_error
from app.integrity_client import IntegrityUnavailable, integrity_post_sync
from app.live_test import recording_path
from app.models import Invite, Job, LiveApplication, LiveTest, User
from app.permissions import require_type

router = APIRouter(prefix="/api/hiring")

COUNTS = ("clear", "cleared")  # review states in which a passed test can be used
WAITING = ("processing", "needs_review")

JobId = Annotated[str, PathParameter(min_length=1, max_length=100)]
LiveTestId = Annotated[str, PathParameter(pattern=r"^live_[0-9a-f]{32}$")]


class SuggestRequest(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    description: str = Field(default="", max_length=2000)


class NewJob(SuggestRequest):
    company: str = Field(min_length=2, max_length=200)
    tests: list[str] = Field(min_length=1, max_length=4)


class Decision(BaseModel):
    decision: Literal["clear", "confirm"]
    note: str = Field(min_length=3, max_length=500)


def _catalog() -> dict[str, Any]:
    reply = integrity_post_sync("/integrity/live/catalog", None)
    if not reply.get("tests"):
        raise IntegrityUnavailable("No tests.")
    return reply


def _actions_done(test: LiveTest) -> int:
    return sum(1 for state in test.steps.values() if state.get("passed"))


def test_state(tests: list[LiveTest], pass_mark: int = 3) -> str:
    """Where one student stands on one test, over all their tries."""
    good = [t for t in tests if t.finished_at is not None and _actions_done(t) >= pass_mark]
    if any(t.review_status in COUNTS for t in good):
        return "passed"
    if any(t.review_status in WAITING for t in good):
        return "checking"
    return "not_passed"


def _states(db: Session, student_id: str, test_ids: list[str]) -> dict[str, str]:
    rows = db.scalars(select(LiveTest).where(LiveTest.user_id == student_id)).all()
    return {test_id: test_state([r for r in rows if r.test_id == test_id]) for test_id in test_ids}


def _job_reply(job: Job) -> dict[str, Any]:
    return {"id": job.id, "title": job.title, "company": job.company,
            "description": job.description or "", "tests": job.tests or []}


@router.get("/tests")
def catalog(user: User = Depends(get_current_user)):
    try:
        return _catalog()
    except IntegrityUnavailable:
        return api_error("RUNNER_BUSY", "The test service is unavailable. Try again.")


@router.post("/suggest")
def suggest(payload: SuggestRequest, user: User = Depends(get_current_user)):
    require_type(user, {"employer"})
    try:
        return integrity_post_sync("/integrity/live/suggest", payload.model_dump())
    except IntegrityUnavailable:
        return api_error("RUNNER_BUSY", "Suggestions are unavailable. Pick the tests yourself.")


@router.post("/jobs")
def create_job(payload: NewJob, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"employer"})
    try:
        known = {item["id"] for item in _catalog()["tests"]}
    except IntegrityUnavailable:
        return api_error("RUNNER_BUSY", "The test service is unavailable. Try again.")
    tests = list(dict.fromkeys(payload.tests))
    if not set(tests) <= known:
        return api_error("VALIDATION", "Unknown test.")
    job = Job(id="job_" + uuid.uuid4().hex, title=payload.title, company=payload.company,
              description=payload.description, tests=tests, role_id=None, employer_id=user.id, keywords=[])
    db.add(job)
    db.commit()
    return _job_reply(job)


@router.get("/jobs")
def jobs(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """An employer gets their own jobs; a student gets every job and where they stand."""
    require_type(user, {"student", "employer"})
    query = select(Job).order_by(Job.id)
    if user.type == "employer":
        query = query.where(Job.employer_id == user.id)
    reply = []
    for job in db.scalars(query).all():
        if not job.tests:
            continue
        item = _job_reply(job)
        applications = select(LiveApplication).where(LiveApplication.job_id == job.id)
        if user.type == "employer":
            item["applicants"] = len(db.scalars(applications).all())
        else:
            states = _states(db, user.id, job.tests)
            item["states"] = states
            item["applied"] = db.scalar(applications.where(LiveApplication.student_id == user.id)) is not None
            item["canApply"] = not item["applied"] and all(s == "passed" for s in states.values())
        reply.append(item)
    return reply


@router.post("/jobs/{job_id}/apply")
def apply(job_id: JobId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    job = db.get(Job, job_id)
    if job is None or not job.tests:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    existing = db.scalar(select(LiveApplication).where(
        LiveApplication.job_id == job.id, LiveApplication.student_id == user.id))
    if existing is None:
        if any(state != "passed" for state in _states(db, user.id, job.tests).values()):
            return api_error("NOT_PASSED", "Pass every test this job asks for first.")
        existing = LiveApplication(id="lapp_" + uuid.uuid4().hex, job_id=job.id, student_id=user.id, created_at=utc_now())
        db.add(existing)
        db.commit()
    return {"applicationId": existing.id}


@router.get("/jobs/{job_id}/applicants")
def applicants(job_id: JobId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"employer"})
    job = db.get(Job, job_id)
    if job is None or job.employer_id != user.id:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    cards = []
    for application in db.scalars(select(LiveApplication).where(LiveApplication.job_id == job.id)).all():
        student = db.get(User, application.student_id)
        rows = db.scalars(select(LiveTest).where(LiveTest.user_id == student.id)).all()
        results, reviewed = [], False
        for test_id in job.tests or []:
            usable = [r for r in rows if r.test_id == test_id and r.finished_at and r.review_status in COUNTS]
            if not usable:
                break  # a reviewer has since stopped this test from counting
            best = max(usable, key=_actions_done)
            reviewed = reviewed or best.review_status == "cleared"
            results.append({"testId": test_id, "done": _actions_done(best), "of": len(best.public["steps"])})
        else:
            invite = db.scalar(select(Invite).where(Invite.job_id == job.id, Invite.candidate_code == student.candidate_code))
            cards.append({
                "candidateCode": student.candidate_code,
                "results": results,
                "integrity": "reviewed" if reviewed else "clear",
                "inviteStatus": invite.status if invite else None,
                "inviteId": invite.id if invite else None,
            })
    cards.sort(key=lambda c: (-sum(r["done"] for r in c["results"]), c["candidateCode"]))
    return cards


@router.get("/reviews")
def reviews(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"reviewer"})
    rows = db.scalars(select(LiveTest).where(LiveTest.review_status.in_(WAITING)).order_by(LiveTest.finished_at)).all()
    reply = []
    for test in rows:
        student = db.get(User, test.user_id)
        reply.append({
            "id": test.id,
            "candidateCode": student.candidate_code if student else None,
            "testId": test.test_id,
            "status": test.review_status,
            "done": _actions_done(test),
            "of": len(test.public["steps"]),
            "aiReviewed": bool(test.ai_reviewed),
            "flags": test.flags or [],
            "hasRecording": recording_path(test.id).exists(),
        })
    return reply


@router.get("/reviews/{live_test_id}/recording")
def review_recording(live_test_id: LiveTestId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"reviewer"})
    test = db.get(LiveTest, live_test_id)
    if test is None or test.review_status not in WAITING or not recording_path(test.id).exists():
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return FileResponse(recording_path(test.id), media_type="video/webm", headers={"Cache-Control": "no-store"})


@router.post("/reviews/{live_test_id}")
def decide(live_test_id: LiveTestId, payload: Decision, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"reviewer"})
    test = db.get(LiveTest, live_test_id, with_for_update=True)
    if test is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    if test.review_status not in WAITING:
        return api_error("WRONG_STATE", "This test is not waiting for a review.")
    test.review_status = "cleared" if payload.decision == "clear" else "confirmed"
    test.reviewer_id = user.id
    test.review_note = payload.note
    db.commit()
    return {"id": test.id, "status": test.review_status}


def register(app) -> None:
    app.include_router(router)
