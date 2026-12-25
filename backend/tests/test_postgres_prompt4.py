import os
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app import main
from app.db import Base, get_db
from app.models import (
    Application,
    Attempt,
    AttemptLevel,
    Invite,
    Job,
    LevelSubmission,
    Score,
    User,
    Viva,
    VivaAnswer,
)
from app.seed import PEOPLE, seed_demo


TEST_DATABASE_URL = os.getenv("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(
    not TEST_DATABASE_URL,
    reason="TEST_DATABASE_URL is required; this suite is PostgreSQL-only",
)


@pytest.fixture
def prompt4_client():
    engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
    with engine.begin() as connection:
        connection.execute(text("CREATE SCHEMA IF NOT EXISTS identity"))
        connection.execute(text("CREATE SCHEMA IF NOT EXISTS app"))
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    sessions = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    old_sessions = main.SessionLocal
    old_worker_mode = main.get_settings().worker_mode
    main.SessionLocal = sessions
    main.get_settings().worker_mode = "separate"
    with sessions() as db:
        seed_demo(db)
        db.add(User(id="employer-2", type="employer", candidate_code=None))
        db.flush()
        db.add(
            Job(
                id="job-2",
                title="Second Data Analyst",
                company="Another Made-up Company",
                role_id="data-analyst",
                employer_id="employer-2",
                keywords=["SQL"],
            )
        )
        db.commit()

    def override_db():
        db = sessions()
        try:
            yield db
        finally:
            db.close()

    main.app.dependency_overrides[get_db] = override_db
    try:
        with TestClient(main.app) as client:
            yield client, sessions
    finally:
        main.app.dependency_overrides.clear()
        main.SessionLocal = old_sessions
        main.get_settings().worker_mode = old_worker_mode
        engine.dispose()


def _token(client: TestClient, user_id: str) -> str:
    response = client.post("/api/auth/demo-login", json={"userId": user_id})
    assert response.status_code == 200, response.text
    return response.json()["token"]


def _seed_passed_applications(sessions) -> None:
    with sessions.begin() as db:
        for index, (student_id, _, *_identity_fields) in enumerate(PEOPLE):
            attempt_id = f"passed-{student_id}"
            db.add(
                Attempt(
                    id=attempt_id,
                    user_id=student_id,
                    role_id="data-analyst",
                    number=1,
                    attempts_left=1,
                    status="passed",
                    lang="en",
                    seed=f"private-seed-{student_id}",
                    levels_private=[],
                    current_level=None,
                    server_now=main.utc_now(),
                    ends_at=None,
                )
            )
            db.flush()
            db.add(
                Application(
                    id=f"application-{student_id}",
                    student_id=student_id,
                    job_id="job-1",
                    attempt_id=attempt_id,
                )
            )
            db.add(
                Score(
                    id=f"score-{student_id}",
                    attempt_id=attempt_id,
                    total=95 + index,
                    breakdown=[{"skill": "SQL", "score": 18, "max": 20}],
                    question_scores=[{"questionId": "q1", "score": 10, "max": 10}],
                    feedback=[],
                    reason={"en": "Strong SQL work.", "hi": "SQL का अच्छा काम।"},
                    change_passed=True,
                )
            )
            db.add(
                AttemptLevel(
                    id=f"level-{student_id}",
                    attempt_id=attempt_id,
                    number=1,
                    public={
                        "questions": [
                            {
                                "id": "q1",
                                "type": "sql",
                                "prompt": {"en": "Find rows.", "hi": "पंक्तियाँ खोजें।"},
                                "points": 10,
                            }
                        ]
                    },
                    private={"hidden": f"not-for-{student_id}"},
                    duration_minutes=10,
                )
            )
            work = (
                "# Aarav Mehta\nSELECT 1"
                if student_id == "student-a"
                else "SELECT 1"
            )
            db.add(
                LevelSubmission(
                    id=f"submission-{student_id}",
                    attempt_id=attempt_id,
                    level_number=1,
                    client_id=f"submission-client-{student_id}",
                    answers={"q1": work},
                    submitted_at=main.utc_now(),
                )
            )
            db.add(
                Viva(
                    id=f"viva-{student_id}",
                    attempt_id=attempt_id,
                    status="done",
                    questions=[
                        {
                            "id": "v1",
                            "text": {
                                "en": "Explain your work.",
                                "hi": "अपने काम को समझाएँ।",
                            },
                            "seconds": 60,
                        }
                    ],
                    change={"questionId": "q1"},
                    private={},
                    change_code="SELECT 1",
                )
            )
            db.flush()
            db.add(
                VivaAnswer(
                    id=f"viva-answer-{student_id}",
                    viva_id=f"viva-{student_id}",
                    client_id=f"viva-client-{student_id}",
                    question_id="v1",
                    text="I checked the rows.",
                    mode="text",
                )
            )


def _make_invite(sessions, *, invite_id: str, candidate_code: str, employer_id: str, job_id: str, status: str, sent_at, expires_at) -> None:
    with sessions.begin() as db:
        db.add(
            Invite(
                id=invite_id,
                job_id=job_id,
                candidate_code=candidate_code,
                employer_id=employer_id,
                status=status,
                sent_at=sent_at,
                expires_at=expires_at,
            )
        )


def test_all_employer_replies_hide_seeded_identity_before_acceptance(prompt4_client):
    client, sessions = prompt4_client
    _seed_passed_applications(sessions)
    now = main.utc_now()
    _make_invite(
        sessions,
        invite_id="pending-a",
        candidate_code="C-7K2M",
        employer_id="employer-1",
        job_id="job-1",
        status="pending",
        sent_at=now,
        expires_at=now + timedelta(hours=72),
    )
    employer_token = _token(client, "employer-1")
    student_headers = {"Authorization": f"Bearer {_token(client, 'student-a')}"}
    headers = {"Authorization": f"Bearer {employer_token}"}
    responses = [
        client.get("/api/employer/jobs", headers=headers),
        client.get("/api/employer/jobs/job-1/candidates", headers=headers),
        client.get("/api/employer/jobs/job-1/candidates/C-7K2M", headers=headers),
        client.get("/api/employer/jobs/job-1/invites", headers=headers),
        client.get("/api/employer/jobs/job-1/comparison", headers=headers),
        client.post(
            "/api/employer/jobs/job-1/invites",
            headers=headers,
            json={"candidateCode": "C-2B4N"},
        ),
        client.get("/api/employer/invites/pending-a/identity", headers=headers),
        client.post(
            "/api/employer/invites/pending-a/outcome",
            headers=headers,
            json={"outcome": "interviewed"},
        ),
    ]
    responses.append(client.get("/api/invites", headers=student_headers))
    assert [response.status_code for response in responses] == [
        200, 200, 200, 200, 200, 200, 403, 403, 200
    ]
    assert responses[6].json()["error"]["code"] == "IDENTITY_LOCKED"
    assert responses[7].json()["error"]["code"] == "IDENTITY_LOCKED"

    raw_responses = "\n".join(response.text for response in responses)
    for person in PEOPLE:
        _, _, name, email, phone, college, _, marks, _ = person
        for secret in (name, email, phone, college, str(marks)):
            assert secret not in raw_responses


def test_name_in_code_comment_is_masked_in_blind_report(prompt4_client):
    client, sessions = prompt4_client
    _seed_passed_applications(sessions)
    headers = {"Authorization": f"Bearer {_token(client, 'employer-1')}"}
    response = client.get("/api/employer/jobs/job-1/candidates/C-7K2M", headers=headers)
    assert response.status_code == 200, response.text
    report = response.json()
    assert report["work"][0]["code"] == "# [hidden]\nSELECT 1"
    assert "Aarav Mehta" not in response.text


def test_other_employer_cannot_access_invite_or_job(prompt4_client):
    client, sessions = prompt4_client
    _seed_passed_applications(sessions)
    now = main.utc_now()
    _make_invite(
        sessions,
        invite_id="other-employer-invite",
        candidate_code="C-7K2M",
        employer_id="employer-2",
        job_id="job-2",
        status="accepted",
        sent_at=now,
        expires_at=now + timedelta(hours=72),
    )
    headers = {"Authorization": f"Bearer {_token(client, 'employer-1')}"}
    identity = client.get(
        "/api/employer/invites/other-employer-invite/identity",
        headers=headers,
    )
    candidates = client.get("/api/employer/jobs/job-2/candidates", headers=headers)
    assert identity.status_code == 403
    assert identity.json()["error"]["code"] == "IDENTITY_LOCKED"
    assert candidates.status_code == 404
    assert candidates.json()["error"]["code"] == "NOT_FOUND"


def test_declined_invite_cannot_be_changed(prompt4_client):
    client, sessions = prompt4_client
    _seed_passed_applications(sessions)
    now = main.utc_now()
    _make_invite(
        sessions,
        invite_id="declined-invite",
        candidate_code="C-7K2M",
        employer_id="employer-1",
        job_id="job-1",
        status="pending",
        sent_at=now,
        expires_at=now + timedelta(hours=72),
    )
    headers = {"Authorization": f"Bearer {_token(client, 'student-a')}"}
    decline = client.post(
        "/api/invites/declined-invite/respond",
        headers=headers,
        json={"decision": "decline"},
    )
    accept = client.post(
        "/api/invites/declined-invite/respond",
        headers=headers,
        json={"decision": "accept"},
    )
    assert decline.status_code == 200
    assert decline.json()["status"] == "declined"
    assert accept.status_code == 409
    assert accept.json()["error"]["code"] == "WRONG_STATE"


def test_accept_one_second_before_expiration(prompt4_client, monkeypatch):
    client, sessions = prompt4_client
    headers = {"Authorization": f"Bearer {_token(client, 'student-a')}"}
    now = main.utc_now()
    expires_at = now + timedelta(hours=72)
    _make_invite(
        sessions,
        invite_id="expires-soon",
        candidate_code="C-7K2M",
        employer_id="employer-1",
        job_id="job-1",
        status="pending",
        sent_at=now,
        expires_at=expires_at,
    )
    monkeypatch.setattr(main, "utc_now", lambda: expires_at - timedelta(seconds=1))
    response = client.post(
        "/api/invites/expires-soon/respond",
        headers=headers,
        json={"decision": "accept"},
    )
    assert response.status_code == 200
    assert response.json()["status"] == "accepted"


def test_accept_one_second_after_expiration_is_rejected(prompt4_client, monkeypatch):
    client, sessions = prompt4_client
    headers = {"Authorization": f"Bearer {_token(client, 'student-a')}"}
    now = main.utc_now()
    expires_at = now + timedelta(hours=72)
    _make_invite(
        sessions,
        invite_id="expired-one-second",
        candidate_code="C-7K2M",
        employer_id="employer-1",
        job_id="job-1",
        status="pending",
        sent_at=now,
        expires_at=expires_at,
    )
    monkeypatch.setattr(main, "utc_now", lambda: expires_at + timedelta(seconds=1))
    response = client.post(
        "/api/invites/expired-one-second/respond",
        headers=headers,
        json={"decision": "accept"},
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "INVITE_EXPIRED"


@pytest.mark.parametrize("status", ["failed", "under_review"])
def test_apply_is_rejected_for_nonpassed_attempt(prompt4_client, status):
    client, sessions = prompt4_client
    attempt_id = f"not-passed-{status}"
    with sessions.begin() as db:
        db.add(
            Attempt(
                id=attempt_id,
                user_id="student-a",
                role_id="data-analyst",
                number=1,
                attempts_left=1,
                status=status,
                lang="en",
                seed=f"private-{status}",
                levels_private=[],
                current_level=None,
                server_now=main.utc_now(),
                ends_at=None,
            )
        )
    headers = {"Authorization": f"Bearer {_token(client, 'student-a')}"}
    response = client.post(
        "/api/jobs/job-1/apply",
        headers=headers,
        json={"attemptId": attempt_id},
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "NOT_PASSED"
