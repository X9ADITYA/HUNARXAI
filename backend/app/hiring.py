"""Jobs that ask for badges, applying, shortlisting, contact, and the human review.

Employers never see a name, a resume, a recording or a flag before the student
accepts their interview call. A flag is only information for the admin. A person
reviews a test only when its student asks for it.
"""
import uuid
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Body, Depends, HTTPException
from fastapi import Path as PathParameter
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.badges import APPROVED, REQUESTED, actions_done, all_badges, badge_states, counts, test_states, tests_to_take, top_badges
from app.clock import utc_now
from app.db import get_db
from app.errors import api_error
from app.identity_vault import contact_details, has_resume, resume_file, save_contact_details, save_resume
from app.integrity_client import IntegrityUnavailable, integrity_post_sync
from app.live_test import recording_path
from app.models import IdentityView, Invite, Job, LiveApplication, LiveTest, User
from app.permissions import require_type
from app.results import discussion_state, test_score

router = APIRouter(prefix="/api/hiring")

MAX_RESUME_BYTES = 2 * 1024 * 1024

JobId = Annotated[str, PathParameter(min_length=1, max_length=100)]
InviteId = Annotated[str, PathParameter(min_length=1, max_length=100)]
CandidateCode = Annotated[str, PathParameter(min_length=1, max_length=20)]
LiveTestId = Annotated[str, PathParameter(pattern=r"^live_[0-9a-f]{32}$")]


class Payload(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)


class SuggestRequest(Payload):
    title: str = Field(min_length=2, max_length=200)
    description: str = Field(default="", max_length=2000)


class NewJob(SuggestRequest):
    company: str = Field(min_length=2, max_length=200)
    badges: list[str] = Field(min_length=1, max_length=10)
    location: str = Field(default="", max_length=100)
    workType: Literal["full_time", "part_time", "internship", "contract"] = "full_time"
    pay: str = Field(default="", max_length=100)


class JobStatus(BaseModel):
    open: bool


class Sorting(Payload):
    stage: Literal["new", "shortlisted", "passed_over"]
    note: str = Field(default="", max_length=500)


class ContactDetails(Payload):
    name: str = Field(min_length=2, max_length=200)
    phone: str = Field(default="", max_length=20, pattern=r"^[0-9+ ()-]*$")
    college: str = Field(default="", max_length=200)


class Decision(BaseModel):
    decision: Literal["clear", "confirm"]
    note: str = Field(min_length=3, max_length=500)


def _catalog() -> dict[str, Any]:
    reply = integrity_post_sync("/integrity/live/catalog", None)
    if not reply.get("tests"):
        raise IntegrityUnavailable("No tests.")
    return reply


def _no_catalog():
    return api_error("RUNNER_BUSY", "The test service is unavailable. Try again.")


def _student_tests(db: Session, student_id: str) -> list[LiveTest]:
    return list(db.scalars(select(LiveTest).where(LiveTest.user_id == student_id)).all())


def _standing(db: Session, student_id: str, catalog: dict[str, Any], rows: list[LiveTest] | None = None) -> dict[str, str]:
    """Where a student stands on every badge."""
    rows = _student_tests(db, student_id) if rows is None else rows
    return badge_states(catalog["tests"], rows, catalog["passMark"], discussion_state(db, student_id))


def _can_use(job: Job, states: dict[str, str]) -> bool:
    return all(states.get(badge) == "passed" for badge in job.tests or [])


def _job_reply(job: Job) -> dict[str, Any]:
    return {"id": job.id, "title": job.title, "company": job.company, "description": job.description or "",
            "badges": job.tests or [], "location": job.location or "", "workType": job.work_type or "full_time",
            "pay": job.pay or "", "open": job.closed_at is None}


def _own_job(db: Session, job_id: str, user: User) -> Job:
    require_type(user, {"employer"})
    job = db.get(Job, job_id)
    if job is None or job.employer_id != user.id or not job.tests:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return job


@router.get("/tests")
def catalog(user: User = Depends(get_current_user)):
    try:
        return _catalog()
    except IntegrityUnavailable:
        return _no_catalog()


@router.get("/badges")
def badges(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Every badge there is; a student also gets where they stand on each."""
    require_type(user, {"student", "employer"})
    try:
        tests = _catalog()
    except IntegrityUnavailable:
        return _no_catalog()
    reply: dict[str, Any] = {"badges": all_badges(tests["tests"])}
    if user.type == "student":
        reply["states"] = _standing(db, user.id, tests)
    return reply


@router.post("/suggest")
def suggest(payload: SuggestRequest, user: User = Depends(get_current_user)):
    require_type(user, {"employer"})
    try:
        reply = integrity_post_sync("/integrity/live/suggest", payload.model_dump())
    except IntegrityUnavailable:
        return api_error("RUNNER_BUSY", "Suggestions are unavailable. Pick the badges yourself.")
    return {"badges": reply["tests"], "why": reply["why"], "source": reply["source"]}


@router.post("/jobs")
def create_job(payload: NewJob, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"employer"})
    try:
        known = {badge["id"] for badge in all_badges(_catalog()["tests"])}
    except IntegrityUnavailable:
        return _no_catalog()
    if not set(payload.badges) <= known:
        return api_error("VALIDATION", "Unknown badge.")
    job = Job(id="job_" + uuid.uuid4().hex, title=payload.title, company=payload.company,
              description=payload.description, tests=list(dict.fromkeys(payload.badges)),
              location=payload.location, work_type=payload.workType, pay=payload.pay,
              role_id=None, employer_id=user.id, keywords=[])
    db.add(job)
    db.commit()
    return _job_reply(job)


@router.get("/jobs")
def jobs(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """An employer gets their own jobs; a student gets open jobs, and closed ones they applied to."""
    require_type(user, {"student", "employer"})
    query = select(Job).order_by(Job.id)
    states: dict[str, str] = {}
    if user.type == "employer":
        query = query.where(Job.employer_id == user.id)
    else:
        try:
            tests = _catalog()
        except IntegrityUnavailable:
            return _no_catalog()
        rows = _student_tests(db, user.id)
        states, each = _standing(db, user.id, tests, rows), test_states(tests["tests"], rows, tests["passMark"])
    reply = []
    for job in db.scalars(query).all():
        if not job.tests:
            continue
        item = _job_reply(job)
        if user.type == "employer":
            item["applicants"] = db.scalar(select(func.count(LiveApplication.id)).where(LiveApplication.job_id == job.id))
        else:
            item["applied"] = db.scalar(select(LiveApplication.id).where(
                LiveApplication.job_id == job.id, LiveApplication.student_id == user.id)) is not None
            if not item["open"] and not item["applied"]:
                continue
            item["states"] = {badge: states.get(badge, "not_passed") for badge in job.tests}
            item["toTake"] = tests_to_take(tests["tests"], job.tests, states, each)
            item["canApply"] = item["open"] and not item["applied"] and _can_use(job, states)
        reply.append(item)
    return reply


@router.post("/jobs/{job_id}/status")
def set_job_status(job_id: JobId, payload: JobStatus, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """A closed job takes no new applications. Everything about its candidates stays."""
    job = _own_job(db, job_id, user)
    job.closed_at = None if payload.open else (job.closed_at or utc_now())
    db.commit()
    return _job_reply(job)


@router.post("/jobs/{job_id}/apply")
def apply(job_id: JobId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    job = db.get(Job, job_id)
    if job is None or not job.tests:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    existing = db.scalar(select(LiveApplication).where(
        LiveApplication.job_id == job.id, LiveApplication.student_id == user.id))
    if existing is None:
        if job.closed_at is not None:
            return api_error("WRONG_STATE", "This job is closed.")
        try:
            tests = _catalog()
        except IntegrityUnavailable:
            return _no_catalog()
        if not _can_use(job, _standing(db, user.id, tests)):
            return api_error("NOT_PASSED", "Earn every badge this job asks for first.")
        existing = LiveApplication(id="lapp_" + uuid.uuid4().hex, job_id=job.id, student_id=user.id, created_at=utc_now())
        db.add(existing)
        db.commit()
    return {"applicationId": existing.id}


@router.get("/notifications")
def notifications(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """The latest applications to this employer's jobs, newest first. Codes only."""
    require_type(user, {"employer"})
    mine = (select(LiveApplication, Job, User.candidate_code).join(Job, Job.id == LiveApplication.job_id)
            .join(User, User.id == LiveApplication.student_id).where(Job.employer_id == user.id))
    unseen = db.scalar(select(func.count()).select_from(mine.where(LiveApplication.seen_at.is_(None)).with_only_columns(LiveApplication.id).subquery()))
    return {"unseen": unseen, "items": [{
        "id": application.id, "jobId": job.id, "jobTitle": job.title, "candidateCode": code,
        "at": application.created_at.isoformat(), "seen": application.seen_at is not None,
    } for application, job, code in db.execute(mine.order_by(LiveApplication.created_at.desc(), LiveApplication.id).limit(20)).all()]}


@router.post("/notifications/seen")
def notifications_seen(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"employer"})
    now = utc_now()
    jobs_of_mine = select(Job.id).where(Job.employer_id == user.id)
    for application in db.scalars(select(LiveApplication).where(
            LiveApplication.job_id.in_(jobs_of_mine), LiveApplication.seen_at.is_(None))).all():
        application.seen_at = now
    db.commit()
    return {"unseen": 0}


@router.get("/jobs/{job_id}/applicants")
def applicants(job_id: JobId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    job = _own_job(db, job_id, user)
    try:
        reply = _catalog()
    except IntegrityUnavailable:
        return _no_catalog()
    tests, pass_mark = reply["tests"], reply["passMark"]
    invites = {i.candidate_code: i for i in db.scalars(select(Invite).where(Invite.job_id == job.id)).all()}
    cards = []
    for application in db.scalars(select(LiveApplication).where(LiveApplication.job_id == job.id)).all():
        student = db.get(User, application.student_id)
        rows = _student_tests(db, student.id)
        states = _standing(db, student.id, reply, rows)
        if not _can_use(job, states):
            continue  # a reviewer has since stopped a test from counting
        results, reviewed = [], False
        for test in tests:
            passed = [r for r in rows if r.test_id == test["id"] and counts(r, pass_mark)]
            if passed:
                best = max(passed, key=actions_done)
                reviewed = reviewed or best.review_status in ("cleared", APPROVED)
                results.append({"testId": test["id"], "done": actions_done(best), "of": len(best.public["steps"])})
        invite = invites.get(student.candidate_code)
        late = invite is not None and invite.status == "pending" and utc_now() >= invite.expires_at
        cards.append({
            "candidateCode": student.candidate_code,
            "badges": top_badges(tests, states),
            "results": results,
            "integrity": "reviewed" if reviewed else "clear",
            "stage": application.stage or "new",
            "note": application.note or "",
            "hasResume": has_resume(db, student.candidate_code),
            "inviteStatus": ("expired" if late else invite.status) if invite else None,
            "inviteId": invite.id if invite else None,
        })
    cards.sort(key=lambda c: (-len(c["results"]), -sum(r["done"] for r in c["results"]), c["candidateCode"]))
    return cards


@router.post("/jobs/{job_id}/applicants/{candidate_code}")
def sort_applicant(job_id: JobId, candidate_code: CandidateCode, payload: Sorting,
                   db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Moves a candidate between new, shortlisted and passed over. The student is not told."""
    job = _own_job(db, job_id, user)
    application = db.scalar(
        select(LiveApplication).join(User, User.id == LiveApplication.student_id)
        .where(LiveApplication.job_id == job.id, User.candidate_code == candidate_code))
    if application is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    application.stage, application.note = payload.stage, payload.note
    db.commit()
    return {"candidateCode": candidate_code, "stage": application.stage, "note": application.note}


@router.get("/invites/{invite_id}/resume")
def candidate_resume(invite_id: InviteId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"employer"})
    invite = db.get(Invite, invite_id)
    job = db.get(Job, invite.job_id) if invite is not None else None
    if job is None or invite.employer_id != user.id or job.employer_id != user.id or invite.status != "accepted":
        return api_error("IDENTITY_LOCKED", "The resume is available only after the student accepts.")
    content = resume_file(db, invite.candidate_code)
    if content is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    db.add(IdentityView(id=f"iview_{uuid.uuid4().hex}", invite_id=invite.id, employer_id=user.id, viewed_at=utc_now()))
    db.commit()
    return _pdf(content, invite.candidate_code)


def _pdf(content: bytes, name: str) -> Response:
    # Always a download: a PDF from a stranger is never opened inside our own page.
    return Response(content, media_type="application/pdf", headers={
        "Content-Disposition": f'attachment; filename="resume-{name}.pdf"',
        "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})


def _details(db: Session, user: User) -> dict[str, Any]:
    details = contact_details(db, user.id)
    if details is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return details


@router.get("/profile")
def profile(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    return _details(db, user)


@router.post("/profile")
def save_profile(payload: ContactDetails, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    save_contact_details(db, user.id, payload.name, payload.phone, payload.college)
    db.commit()
    return _details(db, user)


@router.post("/profile/resume")
def upload_resume(data: Annotated[bytes, Body(media_type="application/pdf")],
                  db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    _details(db, user)
    if not data.startswith(b"%PDF-") or len(data) > MAX_RESUME_BYTES:
        return api_error("VALIDATION", "The resume must be a PDF of at most 2 MB.")
    save_resume(db, user.id, data)
    db.commit()
    return _details(db, user)


@router.delete("/profile/resume")
def delete_resume(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"student"})
    save_resume(db, user.id, None)
    db.commit()
    return _details(db, user)


@router.get("/reviews")
def reviews(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"reviewer"})
    rows = db.scalars(select(LiveTest).where(LiveTest.review_status == REQUESTED).order_by(LiveTest.finished_at)).all()
    reply = []
    for test in rows:
        student = db.get(User, test.user_id)
        reply.append({
            "id": test.id,
            "candidateCode": student.candidate_code if student else None,
            "testId": test.test_id,
            "status": test.review_status,
            "requested": True,
            "score": test_score(test),
            "done": actions_done(test),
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
    if test is None or test.review_status != REQUESTED or not recording_path(test.id).exists():
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return FileResponse(recording_path(test.id), media_type="video/webm", headers={"Cache-Control": "no-store"})


@router.post("/reviews/{live_test_id}")
def decide(live_test_id: LiveTestId, payload: Decision, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_type(user, {"reviewer"})
    test = db.get(LiveTest, live_test_id, with_for_update=True)
    if test is None:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    if test.review_status != REQUESTED:
        return api_error("WRONG_STATE", "This test is not waiting for a review.")
    test.review_status = APPROVED if payload.decision == "clear" else "declined"
    test.reviewer_id = user.id
    test.review_note = payload.note
    db.commit()
    return {"id": test.id, "status": test.review_status}


def register(app) -> None:
    app.include_router(router)
