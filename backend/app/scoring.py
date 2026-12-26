"""The AI scoring of a student. It runs by itself after every checked test and every discussion report.

The score is the average of the best result in each test. The AI only writes what stands out, and gets
results only: no name, no code, no recording and no flag.
"""
import logging
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.clock import utc_now
from app.integrity_client import IntegrityUnavailable
from app.models import LiveTest, StudentAnalysis
from app.results import analysis_reply, discussions, report_score, step_results, test_score

__all__ = ["NothingToScore", "analyse_student", "analysis_reply", "score_student"]
logger = logging.getLogger(__name__)


class NothingToScore(Exception):
    pass


def analyse_student(db: Session, student_id: str, post) -> StudentAnalysis:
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
        raise NothingToScore
    db.commit()  # nothing is held while the AI writes
    written = post("/integrity/student/analysis", {"tests": tests, "discussions": said}, timeout=70)
    try:
        analysis = {"aiReviewed": written["aiReviewed"] is True, "summary": str(written["summary"]),
                    "strengths": [str(s) for s in written["strengths"]], "toPractise": [str(s) for s in written["toPractise"]],
                    "basedOn": [{"name": item["name"], "score": item["score"]} for item in tests]
                    + [{"name": "discussion", "score": item["score"]} for item in said]}
    except (KeyError, TypeError) as error:
        raise IntegrityUnavailable("The analysis was not usable.") from error
    row: Any = db.get(StudentAnalysis, student_id) or StudentAnalysis(user_id=student_id)
    row.score, row.analysis, row.created_at = round(sum(scores) / len(scores)), analysis, utc_now()
    db.add(row)
    db.commit()
    return row


def score_student(student_id: str, sessions, post) -> None:
    """In the background. The caller hands over its own database sessions and its way to the AI service."""
    try:
        with sessions() as db:
            analyse_student(db, student_id, post)
    except NothingToScore:
        pass
    except Exception:
        logger.exception("The automatic AI scoring did not run.")
