"""Only students who passed the required tests can apply; flags wait for a person."""
import pytest

from app import hiring, live_test
from app.config import get_settings
from tests.test_postgres_prompt2 import TEST_DATABASE_URL, auth_token, postgres_client  # noqa: F401

pytestmark = pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is required")

STEPS = [{"id": f"s{n}", "kind": "point", "seconds": 30, "prompt": {"en": "Point.", "hi": "दिखाइए।"}} for n in range(4)]

TESTS = [{"id": f"{skill}-{level}", "skill": skill, "level": level, "title": {"en": skill, "hi": skill}}
         for skill in ("python", "sql") for level in (1, 2)]
PDF = b"%PDF-1.4 made up"


class Integrity:
    flagged = False

    def __call__(self, path, payload, timeout=10):
        if path == "/integrity/live/catalog":
            return {"tests": TESTS, "passMark": 3}
        if path == "/integrity/live/suggest":
            return {"tests": ["sql-1"], "why": "SQL work.", "source": "ai"}
        if path == "/integrity/live/steps":
            return {"public": {"code": "x", "steps": STEPS}, "private": {}}
        if path == "/integrity/live/check":
            return {"passed": True}
        flags = [{"code": "PASTE", "severity": "medium", "reason": {"en": "Paste.", "hi": "पेस्ट।"}}]
        return {"flags": flags if self.flagged else [], "aiReviewed": False, "needsReview": self.flagged}


@pytest.fixture
def world(postgres_client, monkeypatch, tmp_path):  # noqa: F811
    client, sessions = postgres_client
    integrity = Integrity()
    for module in (hiring, live_test):
        monkeypatch.setattr(module, "integrity_post_sync", integrity)
    monkeypatch.setattr(live_test, "SessionLocal", sessions)
    monkeypatch.setattr(get_settings(), "upload_dir", str(tmp_path))
    who = {u: {"Authorization": "Bearer " + auth_token(client, u)} for u in ("student-a", "employer-1", "reviewer-1")}
    job = client.post("/api/hiring/jobs", headers=who["employer-1"], json={
        "title": "Data helper", "company": "Made-up Co", "description": "SQL reports", "badges": ["sql-1"]})
    assert job.status_code == 200, job.text
    return client, integrity, who["student-a"], who["employer-1"], who["reviewer-1"], job.json()["id"]


def take_test(client, student, test="sql-1", answers=4):
    test_id = client.post("/api/live-tests", headers=student,
                          json={"lang": "en", "consent": True, "testId": test}).json()["id"]
    for step in STEPS[:answers]:
        client.post(f"/api/live-tests/{test_id}/steps/{step['id']}/open", headers=student)
        client.post(f"/api/live-tests/{test_id}/steps/{step['id']}/answer", headers=student, json={"target": "1:0"})
    client.post(f"/api/live-tests/{test_id}/finish", headers=student, json={"chunks": 0})
    return test_id


def mine(client, student, job):
    return next(j for j in client.get("/api/hiring/jobs", headers=student).json() if j["id"] == job)


def test_apply_only_after_passing_and_employer_sees_no_name(world):
    client, _, student, employer, _, job = world
    assert client.post(f"/api/hiring/jobs/{job}/apply", headers=student).status_code == 409
    take_test(client, student)
    assert mine(client, student, job)["canApply"] is True
    assert client.post(f"/api/hiring/jobs/{job}/apply", headers=student).status_code == 200
    reply = client.get(f"/api/hiring/jobs/{job}/applicants", headers=employer)
    card = reply.json()[0]
    assert card["results"] == [{"testId": "sql-1", "done": 4, "of": 4}]
    assert set(card) == {"candidateCode", "badges", "results", "integrity", "stage", "note", "hasResume",
                         "inviteStatus", "inviteId"}
    invite = client.post(f"/api/employer/jobs/{job}/invites", headers=employer,
                         json={"candidateCode": card["candidateCode"]})
    assert invite.status_code == 200, invite.text


def test_a_flag_holds_nothing_back_and_a_person_looks_only_when_asked(world):
    client, integrity, student, employer, reviewer, job = world
    integrity.flagged = True
    test_id = take_test(client, student, answers=2)
    assert mine(client, student, job)["states"] == {"sql-1": "not_passed"}
    assert client.get("/api/hiring/reviews", headers=employer).status_code == 403
    assert client.get("/api/hiring/reviews", headers=reviewer).json() == []
    ask = f"/api/results/live-tests/{test_id}/ask-review"
    assert client.post(ask, headers=employer).status_code == 403
    assert client.post(ask, headers=student).json()["reviewStatus"] == "requested"
    assert client.post(ask, headers=student).status_code == 409
    assert mine(client, student, job)["states"] == {"sql-1": "checking"}
    [waiting] = client.get("/api/hiring/reviews", headers=reviewer).json()
    assert (waiting["id"], waiting["requested"], waiting["score"], waiting["flags"][0]["code"]) == (test_id, True, 50, "PASTE")
    decision = {"decision": "clear", "note": "Good reasoning, slow mouse."}
    assert client.post(f"/api/hiring/reviews/{test_id}", headers=reviewer, json=decision).json()["status"] == "approved"
    assert mine(client, student, job)["canApply"] is True
    own = client.get("/api/results", headers=student).json()["liveTests"][0]
    assert (own["state"], own["score"], own["reviewNote"], own["mayAskReview"]) == ("passed", 50, decision["note"], False)
    assert client.post(f"/api/hiring/reviews/{test_id}", headers=reviewer, json=decision).status_code == 409
    assert mine(client, student, job)["states"] == {"sql-1": "passed"}
    assert client.get(f"/api/results/live-tests/{test_id}/replay", headers=student).json()["code"] == "x"


def test_employers_cannot_see_each_others_applicants(world):
    client, _, student, _, _, job = world
    assert client.get(f"/api/hiring/jobs/{job}/applicants", headers=student).status_code == 403
    assert client.post("/api/hiring/suggest", headers=student, json={"title": "ab"}).status_code == 403


def post_job(client, employer, badges, **more):
    return client.post("/api/hiring/jobs", headers=employer,
                       json={"title": "Data helper", "company": "Made-up Co", "badges": badges, **more})


def test_a_higher_level_covers_a_lower_one_and_tests_are_counted(world):
    client, _, student, employer, _, job = world
    two = post_job(client, employer, ["tests-2"]).json()["id"]
    hard = post_job(client, employer, ["sql-2"]).json()["id"]
    take_test(client, student, "sql-1")
    take_test(client, student, "sql-1")  # the same test twice is still one test
    assert (mine(client, student, hard)["canApply"], mine(client, student, two)["canApply"]) == (False, False)
    take_test(client, student, "sql-2")
    assert mine(client, student, hard)["canApply"] is True
    assert mine(client, student, two)["canApply"] is True
    states = client.get("/api/hiring/badges", headers=student).json()["states"]
    assert states == {"python-1": "not_passed", "python-2": "not_passed", "sql-1": "passed", "sql-2": "passed",
                      "tests-2": "passed", "tests-3": "not_passed", "tests-4": "not_passed", "discussion": "not_passed"}
    client.post(f"/api/hiring/jobs/{job}/apply", headers=student)
    card = client.get(f"/api/hiring/jobs/{job}/applicants", headers=employer).json()[0]
    assert card["badges"] == ["sql-2", "tests-2"]


def test_level_two_alone_is_enough_for_a_level_one_job(world):
    client, _, student, _, _, job = world
    take_test(client, student, "sql-2")
    assert mine(client, student, job)["canApply"] is True


def test_job_details_unknown_badges_and_closing(world):
    client, _, student, employer, reviewer, job = world
    assert post_job(client, employer, ["welding-9"]).status_code == 422
    assert post_job(client, employer, []).status_code == 422
    made = post_job(client, employer, ["sql-1"], location="Pune", workType="internship", pay="15,000 a month").json()
    assert (made["location"], made["workType"], made["pay"], made["open"]) == ("Pune", "internship", "15,000 a month", True)
    take_test(client, student)
    assert client.post(f"/api/hiring/jobs/{job}/status", headers=student, json={"open": False}).status_code == 403
    client.post(f"/api/hiring/jobs/{job}/status", headers=employer, json={"open": False})
    assert job not in [j["id"] for j in client.get("/api/hiring/jobs", headers=student).json()]
    assert client.post(f"/api/hiring/jobs/{job}/apply", headers=student).status_code == 409
    client.post(f"/api/hiring/jobs/{job}/status", headers=employer, json={"open": True})
    assert client.post(f"/api/hiring/jobs/{job}/apply", headers=student).status_code == 200


def test_shortlist_then_contact_and_resume_only_after_accepting(world):
    client, _, student, employer, _, job = world
    details = {"name": "Aarav Mehta", "phone": "+91 90000 00001", "college": "Unranked Institute"}
    assert client.post("/api/hiring/profile", headers=student, json=details).json()["phone"] == details["phone"]
    pdf = {**student, "Content-Type": "application/pdf"}
    assert client.post("/api/hiring/profile/resume", headers=pdf, content=b"<html>").status_code == 422
    assert client.post("/api/hiring/profile/resume", headers=pdf, content=PDF + b"x" * 2_100_000).status_code == 422
    big = PDF + b"x" * 1_500_000
    assert client.post("/api/hiring/profile/resume", headers=pdf, content=big).json()["hasResume"] is True

    take_test(client, student)
    client.post(f"/api/hiring/jobs/{job}/apply", headers=student)
    code = client.get(f"/api/hiring/jobs/{job}/applicants", headers=employer).json()[0]["candidateCode"]
    path = f"/api/hiring/jobs/{job}/applicants/{code}"
    assert client.post(path, headers=student, json={"stage": "shortlisted"}).status_code == 403
    assert client.post(path + "X", headers=employer, json={"stage": "shortlisted"}).status_code == 404
    client.post(path, headers=employer, json={"stage": "shortlisted", "note": "Strong SQL"})
    reply = client.get(f"/api/hiring/jobs/{job}/applicants", headers=employer)
    assert (reply.json()[0]["stage"], reply.json()[0]["note"]) == ("shortlisted", "Strong SQL")
    assert "Aarav" not in reply.text and "90000" not in reply.text
    assert "Strong SQL" not in client.get("/api/hiring/jobs", headers=student).text

    invite = client.post(f"/api/employer/jobs/{job}/invites", headers=employer, json={"candidateCode": code}).json()["id"]
    resume = f"/api/hiring/invites/{invite}/resume"
    assert client.get(resume, headers=employer).status_code == 403
    client.post(f"/api/invites/{invite}/respond", headers=student, json={"decision": "accept"})
    assert client.get(resume, headers=student).status_code == 403
    download = client.get(resume, headers=employer)
    assert download.content == big and download.headers["content-disposition"].startswith("attachment")
    assert client.get(f"/api/employer/invites/{invite}/identity", headers=employer).json()["phone"] == details["phone"]

    assert client.delete("/api/hiring/profile/resume", headers=student).json()["hasResume"] is False
    assert client.get(resume, headers=employer).status_code == 404


def test_the_employer_is_told_about_a_new_application(world):
    client, _, student, employer, reviewer, job = world
    take_test(client, student)
    assert client.get("/api/hiring/notifications", headers=employer).json() == {"unseen": 0, "items": []}
    client.post(f"/api/hiring/jobs/{job}/apply", headers=student)
    news = client.get("/api/hiring/notifications", headers=employer).json()
    assert news["unseen"] == 1 and news["items"][0]["candidateCode"] == "C-7K2M" and "name" not in str(news["items"][0]).lower()
    client.post("/api/hiring/notifications/seen", headers=employer)
    assert client.get("/api/hiring/notifications", headers=employer).json()["unseen"] == 0
    assert client.get("/api/hiring/notifications", headers=student).status_code == 403


def test_a_job_lists_the_tests_still_to_take(world):
    client, _, student, employer, _, _ = world

    def post(badges):
        return client.post("/api/hiring/jobs", headers=employer, json={
            "title": "Helper", "company": "Made-up Co", "badges": badges}).json()["id"]

    levels, count, talk = post(["sql-1", "sql-2"]), post(["tests-2"]), post(["sql-1", "discussion"])
    assert mine(client, student, levels)["toTake"] == ["sql-2"]  # level 2 covers level 1
    assert mine(client, student, count)["toTake"] == ["python-1", "sql-1"]
    assert mine(client, student, talk)["toTake"] == ["sql-1", "discussion"]
    take_test(client, student, "sql-2")
    assert mine(client, student, levels)["canApply"] is True
    assert mine(client, student, count)["toTake"] == ["python-1"]
    assert mine(client, student, talk)["toTake"] == ["discussion"]


def test_a_student_sees_own_scores(world):
    client, _, student, employer, _, _ = world
    take_test(client, student)
    test = client.get("/api/results", headers=student).json()["liveTests"][0]
    assert (test["score"], test["state"], test["done"], len(test["results"])) == (100, "passed", 4, 4)
    assert "flags" not in test
    assert client.get("/api/results", headers=employer).status_code == 403
