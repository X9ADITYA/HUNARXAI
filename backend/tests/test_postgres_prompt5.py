import asyncio
import os
from datetime import timedelta
from uuid import uuid4

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import sessionmaker

from app import main
from app.config import get_settings
from app.db import Base, get_db
from app.models import (
    Attempt,
    AttemptLevel,
    Event,
    Flag,
    LateAnswer,
    LevelSubmission,
    Review,
    ReviewDecision,
    Score,
    Snapshot,
    Viva,
    VivaAnswer,
)
from app.seed import seed_demo


TEST_DATABASE_URL = os.getenv("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(
    not TEST_DATABASE_URL,
    reason="TEST_DATABASE_URL is required; this suite is PostgreSQL-only",
)


@pytest.fixture
def review_client():
    engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
    with engine.begin() as connection:
        connection.execute(text("CREATE SCHEMA IF NOT EXISTS identity"))
        connection.execute(text("CREATE SCHEMA IF NOT EXISTS app"))
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    sessions = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    old_worker_mode = get_settings().worker_mode
    old_integrity_mode = get_settings().integrity_mode
    get_settings().worker_mode = "separate"
    get_settings().integrity_mode = "fake"

    with sessions() as db:
        seed_demo(db)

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
        get_settings().worker_mode = old_worker_mode
        get_settings().integrity_mode = old_integrity_mode
        engine.dispose()


def _token(client: TestClient, user_id: str) -> str:
    response = client.post("/api/auth/demo-login", json={"userId": user_id})
    assert response.status_code == 200, response.text
    return response.json()["token"]


def _seed_review(
    sessions,
    *,
    attempt_id: str = "review-attempt",
    review_id: str = "review-1",
    student_id: str = "student-a",
    created_at=None,
    total: int = 60,
) -> None:
    now = main.utc_now()
    created_at = created_at or now
    with sessions.begin() as db:
        db.add(
            Attempt(
                id=attempt_id,
                user_id=student_id,
                role_id="data-analyst",
                number=1,
                attempts_left=1,
                status="under_review",
                lang="en",
                seed="fake-review-seed",
                levels_private=[],
                current_level=None,
                server_now=now,
                ends_at=None,
            )
        )
        db.flush()
        db.add(
            AttemptLevel(
                id=f"{attempt_id}-level-1",
                attempt_id=attempt_id,
                number=1,
                public={
                    "questions": [
                        {
                            "id": "q1",
                            "type": "sql",
                            "prompt": {"en": "Select rows.", "hi": "पंक्तियाँ चुनें।"},
                            "points": 10,
                        }
                    ]
                },
                private={"expected": "not returned"},
                duration_minutes=10,
            )
        )
        db.add(
            Score(
                id=f"{attempt_id}-score",
                attempt_id=attempt_id,
                total=total,
                breakdown=[{"skill": "SQL", "score": total, "max": 100}],
                question_scores=[{"questionId": "q1", "score": 8, "max": 10}],
                feedback=[],
                reason={"en": "Flagged for review.", "hi": "जाँच के लिए चिह्नित।"},
                change_passed=True,
            )
        )
        db.add(
            Flag(
                id=f"{attempt_id}-flag",
                attempt_id=attempt_id,
                code="REVIEW_FLAG",
                severity="medium",
                reason={"en": "Please review.", "hi": "कृपया जाँचें।"},
                evidence={"level": 1, "at": now.isoformat()},
            )
        )
        db.add(
            Review(
                id=review_id,
                attempt_id=attempt_id,
                status="pending",
                created_at=created_at,
            )
        )
        db.add(
            LevelSubmission(
                id=f"{attempt_id}-submission",
                attempt_id=attempt_id,
                level_number=1,
                client_id=f"{attempt_id}-submit-client",
                answers={"q1": "SELECT 1"},
                submitted_at=now,
                response=None,
            )
        )
        db.add(
            LateAnswer(
                id=f"{attempt_id}-late",
                attempt_id=attempt_id,
                level_number=1,
                client_id=f"{attempt_id}-late-client",
                accepted_answers={"q1": "SELECT 1"},
                answers={"q1": "SELECT 2"},
                submitted_at=now + timedelta(seconds=5),
                response=None,
            )
        )
        snapshot_id = f"{attempt_id}-snapshot"
        first_event_id = uuid4()
        second_event_id = uuid4()
        db.add(Snapshot(id=snapshot_id, attempt_id=attempt_id, content=b"\xff\xd8\xff"))
        db.add_all(
            [
                Event(
                    id=first_event_id,
                    attempt_id=attempt_id,
                    client_id=uuid4(),
                    type="tab_hidden",
                    phone_at=now,
                    received_at=now + timedelta(seconds=2),
                    level=1,
                    details={"seconds": 4},
                    snapshot_id=snapshot_id,
                ),
                Event(
                    id=second_event_id,
                    attempt_id=attempt_id,
                    client_id=uuid4(),
                    type="offline",
                    phone_at=now + timedelta(seconds=1),
                    received_at=now + timedelta(seconds=1),
                    level=1,
                    details={"seconds": 6},
                    snapshot_id=None,
                ),
            ]
        )
        db.add(
            Viva(
                id=f"{attempt_id}-viva",
                attempt_id=attempt_id,
                status="done",
                ends_at=now,
                started_at=now - timedelta(minutes=8),
                questions=[
                    {
                        "id": "v1",
                        "text": {"en": "Explain this.", "hi": "इसे समझाएँ।"},
                        "seconds": 60,
                        "answered": True,
                    }
                ],
                change={"questionId": "q1", "instruction": {"en": "Adapt it.", "hi": "बदलें।"}},
                private={"never": "return"},
                change_code="SELECT 2",
                change_client_id=None,
                change_response=None,
                realtime_token_count=0,
            )
        )
        db.add(
            VivaAnswer(
                id=f"{attempt_id}-viva-answer",
                viva_id=f"{attempt_id}-viva",
                client_id=f"{attempt_id}-viva-client",
                question_id="v1",
                text="I checked the result.",
                mode="text",
            )
        )


def test_review_list_detail_events_late_work_and_snapshot_permissions(review_client):
    client, sessions = review_client
    now = main.utc_now()
    _seed_review(sessions, created_at=now + timedelta(seconds=2))
    _seed_review(
        sessions,
        attempt_id="older-attempt",
        review_id="older-review",
        student_id="student-b",
        created_at=now,
    )
    reviewer_headers = {"Authorization": f"Bearer {_token(client, 'reviewer-1')}"}

    listed = client.get("/api/reviews?status=pending", headers=reviewer_headers)
    assert listed.status_code == 200, listed.text
    assert [item["id"] for item in listed.json()] == ["older-review", "review-1"]
    assert listed.json()[1]["candidateCode"] == "C-7K2M"
    assert listed.json()[1]["flagCount"] == 1

    detail_response = client.get("/api/reviews/review-1", headers=reviewer_headers)
    assert detail_response.status_code == 200, detail_response.text
    detail = detail_response.json()
    assert detail["candidateCode"] == "C-7K2M"
    assert [event["type"] for event in detail["events"]] == ["offline", "tab_hidden"]
    assert detail["events"][1]["snapshotId"] == "review-attempt-snapshot"
    assert [(item["code"], item["late"]) for item in detail["work"]] == [
        ("SELECT 1", False),
        ("SELECT 2", True),
    ]
    assert detail["viva"]["questions"][0]["answer"] == "I checked the result."
    assert "never" not in detail_response.text
    assert "Aarav Mehta" not in detail_response.text
    assert "Unranked Institute" not in detail_response.text

    snapshot = client.get(
        "/api/reviews/review-1/snapshots/review-attempt-snapshot",
        headers=reviewer_headers,
    )
    assert snapshot.status_code == 200
    assert snapshot.content == b"\xff\xd8\xff"
    assert snapshot.headers["content-type"] == "image/jpeg"
    assert snapshot.headers["cache-control"] == "no-store, no-cache, must-revalidate"

    student_headers = {"Authorization": f"Bearer {_token(client, 'student-a')}"}
    employer_headers = {"Authorization": f"Bearer {_token(client, 'employer-1')}"}
    for headers in (student_headers, employer_headers):
        assert client.get("/api/reviews/review-1", headers=headers).status_code == 403
        assert client.get(
            "/api/reviews/review-1/snapshots/review-attempt-snapshot",
            headers=headers,
        ).status_code == 403


@pytest.mark.parametrize(
    ("decision", "total", "expected_status"),
    [
        ("clear", 59, "failed"),
        ("clear", 60, "passed"),
        ("reject", 60, "rejected"),
        ("retest", 60, "retest"),
    ],
)
def test_review_decisions_record_history_and_update_attempt(
    review_client, decision, total, expected_status
):
    client, sessions = review_client
    _seed_review(sessions, total=total)
    headers = {"Authorization": f"Bearer {_token(client, 'reviewer-1')}"}
    response = client.post(
        "/api/reviews/review-1/decision",
        headers=headers,
        json={"decision": decision, "reason": "Reviewed the evidence and work carefully."},
    )
    assert response.status_code == 200, response.text
    assert response.json()["status"] == {
        "clear": "cleared",
        "reject": "rejected",
        "retest": "retest",
    }[decision]
    assert response.json()["decisions"] == [
        {
            "decision": decision,
            "reason": "Reviewed the evidence and work carefully.",
            "reviewerId": "reviewer-1",
            "at": response.json()["decisions"][0]["at"],
        }
    ]

    with sessions() as db:
        attempt = db.get(Attempt, "review-attempt")
        row = db.scalar(select(ReviewDecision).where(ReviewDecision.review_id == "review-1"))
        assert attempt.status == expected_status
        assert row.old_status == "under_review"
        assert row.new_status == expected_status
        assert row.reviewer_id == "reviewer-1"
        assert row.decision == decision

    repeated = client.post(
        "/api/reviews/review-1/decision",
        headers=headers,
        json={"decision": "reject", "reason": "A second decision must not replace the first."},
    )
    assert repeated.status_code == 409
    assert repeated.json()["error"]["code"] == "WRONG_STATE"
    with sessions() as db:
        assert len(db.scalars(select(ReviewDecision)).all()) == 1

    if decision == "retest":
        student_headers = {"Authorization": f"Bearer {_token(client, 'student-a')}"}
        restarted = client.post(
            "/api/attempts",
            headers=student_headers,
            json={"roleId": "data-analyst", "lang": "en", "consent": True},
        )
        assert restarted.status_code == 200, restarted.text
        assert restarted.json()["number"] == 2


def test_short_reason_and_nonreviewer_rejection_are_rejected(review_client):
    client, sessions = review_client
    _seed_review(sessions)
    student_headers = {"Authorization": f"Bearer {_token(client, 'student-a')}"}
    rejected = client.post(
        "/api/reviews/review-1/decision",
        headers=student_headers,
        json={"decision": "reject", "reason": "Long enough reason, but unauthorized."},
    )
    assert rejected.status_code == 403

    reviewer_headers = {"Authorization": f"Bearer {_token(client, 'reviewer-1')}"}
    short_reason = client.post(
        "/api/reviews/review-1/decision",
        headers=reviewer_headers,
        json={"decision": "reject", "reason": " " * 30},
    )
    assert short_reason.status_code == 422
    assert short_reason.json()["error"]["code"] == "VALIDATION"
    with sessions() as db:
        assert db.get(Attempt, "review-attempt").status == "under_review"
        assert db.scalar(select(ReviewDecision)) is None


def test_only_one_concurrent_review_decision_is_applied(review_client):
    client, sessions = review_client
    _seed_review(sessions)
    headers = {"Authorization": f"Bearer {_token(client, 'reviewer-1')}"}

    async def decide(decision: str):
        transport = httpx.ASGITransport(app=main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as async_client:
            return await async_client.post(
                "/api/reviews/review-1/decision",
                headers=headers,
                json={
                    "decision": decision,
                    "reason": f"Reviewer chose {decision} after checking evidence.",
                },
            )

    async def send_both():
        return await asyncio.gather(decide("clear"), decide("reject"))

    responses = asyncio.run(send_both())
    assert sorted(response.status_code for response in responses) == [200, 409]
    with sessions() as db:
        assert len(db.scalars(select(ReviewDecision)).all()) == 1
