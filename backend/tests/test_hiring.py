"""Only students who passed the required tests can apply; flags wait for a person."""
import pytest

from app import hiring, live_test
from app.config import get_settings
from tests.test_postgres_prompt2 import TEST_DATABASE_URL, auth_token, postgres_client  # noqa: F401

pytestmark = pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is required")

STEPS = [{"id": f"s{n}", "kind": "point", "seconds": 30, "prompt": {"en": "Point.", "hi": "दिखाइए।"}} for n in range(4)]


class Integrity:
    flagged = False

    def __call__(self, path, payload, timeout=10):
        if path == "/integrity/live/catalog":
            return {"tests": [{"id": "python-1"}, {"id": "sql-1"}], "passMark": 3}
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
        "title": "Data helper", "company": "Made-up Co", "description": "SQL reports", "tests": ["sql-1"]})
    assert job.status_code == 200, job.text
    return client, integrity, who["student-a"], who["employer-1"], who["reviewer-1"], job.json()["id"]


def take_test(client, student):
    test_id = client.post("/api/live-tests", headers=student,
                          json={"lang": "en", "consent": True, "testId": "sql-1"}).json()["id"]
    for step in STEPS:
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
    assert set(card) == {"candidateCode", "results", "integrity", "inviteStatus", "inviteId"}
    invite = client.post(f"/api/employer/jobs/{job}/invites", headers=employer,
                         json={"candidateCode": card["candidateCode"]})
    assert invite.status_code == 200, invite.text


def test_a_flag_waits_for_a_reviewer_who_decides(world):
    client, integrity, student, employer, reviewer, job = world
    integrity.flagged = True
    test_id = take_test(client, student)
    assert mine(client, student, job)["states"] == {"sql-1": "checking"}
    assert client.get("/api/hiring/reviews", headers=employer).status_code == 403
    queue = client.get("/api/hiring/reviews", headers=reviewer).json()
    assert [(r["id"], r["flags"][0]["code"]) for r in queue] == [(test_id, "PASTE")]
    decision = {"decision": "clear", "note": "Pasted their own line."}
    assert client.post(f"/api/hiring/reviews/{test_id}", headers=reviewer, json=decision).status_code == 200
    assert mine(client, student, job)["states"] == {"sql-1": "passed"}
    assert client.post(f"/api/hiring/reviews/{test_id}", headers=reviewer, json=decision).status_code == 409


def test_employers_cannot_see_each_others_applicants(world):
    client, _, student, _, _, job = world
    assert client.get(f"/api/hiring/jobs/{job}/applicants", headers=student).status_code == 403
    assert client.post("/api/hiring/suggest", headers=student, json={"title": "ab"}).status_code == 403
