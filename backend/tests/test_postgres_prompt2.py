import asyncio
import io
import json
import os
from datetime import timedelta
from uuid import uuid4

import httpx
import pytest
from PIL import Image
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select, text
from sqlalchemy.orm import sessionmaker

from app import main, task_queue
from app.config import get_settings
from app.db import Base
from app.db import get_db
from app.models import (
    Answer,
    Attempt,
    AttemptLevel,
    Event,
    Flag,
    Invite,
    LateAnswer,
    LevelSubmission,
    Review,
    Score,
    Snapshot,
    TasksQueue,
    Viva,
    VivaAnswer,
)
from app.seed import seed_demo
from app import worker


TEST_DATABASE_URL = os.getenv("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(
    not TEST_DATABASE_URL,
    reason="TEST_DATABASE_URL is required; this suite is PostgreSQL-only",
)


@pytest.fixture
def postgres_client():
    engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
    with engine.begin() as connection:
        connection.execute(text("CREATE SCHEMA IF NOT EXISTS identity"))
        connection.execute(text("CREATE SCHEMA IF NOT EXISTS app"))
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    sessions = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    old_main_sessions = main.SessionLocal
    old_queue_sessions = task_queue.SessionLocal
    old_worker_sessions = worker.SessionLocal
    old_worker_mode = get_settings().worker_mode
    old_integrity_mode = get_settings().integrity_mode
    main.SessionLocal = sessions
    task_queue.SessionLocal = sessions
    worker.SessionLocal = sessions
    get_settings().worker_mode = "separate"
    get_settings().integrity_mode = "fake"
    with sessions() as seed_session:
        seed_demo(seed_session)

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
        main.SessionLocal = old_main_sessions
        task_queue.SessionLocal = old_queue_sessions
        worker.SessionLocal = old_worker_sessions
        get_settings().worker_mode = old_worker_mode
        get_settings().integrity_mode = old_integrity_mode
        engine.dispose()


def auth_token(client: TestClient, user_id: str = "student-a") -> str:
    response = client.post("/api/auth/demo-login", json={"userId": user_id})
    assert response.status_code == 200, response.text
    return response.json()["token"]


def start_attempt(client: TestClient, token: str) -> dict:
    response = client.post(
        "/api/attempts",
        headers={"Authorization": f"Bearer {token}"},
        json={"roleId": "data-analyst", "lang": "en", "consent": True},
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_twenty_simultaneous_starts_create_one_attempt(postgres_client):
    client, sessions = postgres_client
    token = auth_token(client)

    async def send_start():
        transport = httpx.ASGITransport(app=main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as async_client:
            response = await async_client.post(
                "/api/attempts",
                headers={"Authorization": f"Bearer {token}"},
                json={"roleId": "data-analyst", "lang": "en", "consent": True},
            )
            return response.status_code, response.json()

    async def send_all():
        return await asyncio.gather(*(send_start() for _ in range(20)))

    results = asyncio.run(send_all())

    assert all(status == 200 for status, _ in results)
    assert len({body["id"] for _, body in results}) == 1
    with sessions() as db:
        assert db.scalar(select(func.count(Attempt.id))) == 1


def test_third_counted_attempt_is_rejected(postgres_client):
    client, sessions = postgres_client
    token = auth_token(client)
    first = start_attempt(client, token)
    with sessions.begin() as db:
        db.get(Attempt, first["id"]).status = "failed"
    second = start_attempt(client, token)
    with sessions.begin() as db:
        db.get(Attempt, second["id"]).status = "failed"

    response = client.post(
        "/api/attempts",
        headers={"Authorization": f"Bearer {token}"},
        json={"roleId": "data-analyst", "lang": "en", "consent": True},
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "NO_ATTEMPTS_LEFT"


def test_retest_does_not_count_against_attempt_limit(postgres_client):
    client, sessions = postgres_client
    token = auth_token(client)
    first = start_attempt(client, token)
    with sessions.begin() as db:
        db.get(Attempt, first["id"]).status = "retest"
    second = start_attempt(client, token)
    assert second["number"] == 2


def test_submit_replay_returns_same_reply_and_does_not_duplicate(postgres_client):
    client, sessions = postgres_client
    token = auth_token(client)
    attempt = start_attempt(client, token)
    body = {"clientId": str(uuid4()), "answers": {"q1": "SELECT 1"}}
    headers = {"Authorization": f"Bearer {token}"}
    first = client.post(f"/api/attempts/{attempt['id']}/levels/1/submit", headers=headers, json=body)
    replay = client.post(f"/api/attempts/{attempt['id']}/levels/1/submit", headers=headers, json=body)
    assert first.status_code == replay.status_code == 200
    assert first.json() == replay.json()
    other_client = client.post(
        f"/api/attempts/{attempt['id']}/levels/1/submit",
        headers=headers,
        json={"clientId": str(uuid4()), "answers": {"q1": "should not replace"}},
    )
    assert other_client.status_code == 409
    assert other_client.json()["error"]["code"] == "WRONG_STATE"
    with sessions() as db:
        assert db.scalar(select(func.count(LevelSubmission.id))) == 1


def test_level_three_cannot_be_submitted_before_level_two(postgres_client):
    client, _ = postgres_client
    token = auth_token(client)
    attempt = start_attempt(client, token)
    response = client.post(
        f"/api/attempts/{attempt['id']}/levels/3/submit",
        headers={"Authorization": f"Bearer {token}"},
        json={"clientId": str(uuid4()), "answers": {"q3": "[]"}},
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "WRONG_STATE"


def test_old_draft_revision_does_not_overwrite_newer_revision(postgres_client):
    client, sessions = postgres_client
    token = auth_token(client)
    attempt = start_attempt(client, token)
    headers = {"Authorization": f"Bearer {token}"}
    path = f"/api/attempts/{attempt['id']}/draft"
    assert client.put(path, headers=headers, json={"questionId": "q1", "value": "new", "revision": 5}).json() == {"revision": 5}
    assert client.put(path, headers=headers, json={"questionId": "q1", "value": "old", "revision": 4}).json() == {"revision": 5}
    with sessions() as db:
        stored = db.scalar(select(Answer).where(Answer.attempt_id == attempt["id"]))
        assert (stored.value, stored.revision) == ("new", 5)


def test_late_submit_uses_saved_draft_and_preserves_late_payload(postgres_client):
    client, sessions = postgres_client
    token = auth_token(client)
    attempt = start_attempt(client, token)
    headers = {"Authorization": f"Bearer {token}"}
    client.put(
        f"/api/attempts/{attempt['id']}/draft",
        headers=headers,
        json={"questionId": "q1", "value": "server-draft", "revision": 1},
    )
    deadline = main.utc_now() - timedelta(seconds=31)
    with sessions.begin() as db:
        level = db.scalar(select(AttemptLevel).where(AttemptLevel.attempt_id == attempt["id"], AttemptLevel.number == 1))
        level.ends_at = deadline
        answer = db.scalar(select(Answer).where(Answer.attempt_id == attempt["id"], Answer.question_id == "q1"))
        answer.saved_at = deadline - timedelta(seconds=1)

    body = {"clientId": str(uuid4()), "answers": {"q1": "late-client-answer"}}
    response = client.post(f"/api/attempts/{attempt['id']}/levels/1/submit", headers=headers, json=body)
    assert response.status_code == 200
    with sessions() as db:
        late = db.scalar(select(LateAnswer).where(LateAnswer.attempt_id == attempt["id"]))
        assert late.accepted_answers == {"q1": "server-draft"}
        assert late.answers == {"q1": "late-client-answer"}


def test_read_closes_expired_level_using_saved_draft(postgres_client):
    client, sessions = postgres_client
    token = auth_token(client)
    attempt = start_attempt(client, token)
    headers = {"Authorization": f"Bearer {token}"}
    client.put(
        f"/api/attempts/{attempt['id']}/draft",
        headers=headers,
        json={"questionId": "q1", "value": "saved-before-expiry", "revision": 1},
    )
    with sessions.begin() as db:
        level = db.scalar(select(AttemptLevel).where(AttemptLevel.attempt_id == attempt["id"], AttemptLevel.number == 1))
        level.ends_at = main.utc_now() - timedelta(seconds=31)
        answer = db.scalar(select(Answer).where(Answer.attempt_id == attempt["id"], Answer.question_id == "q1"))
        answer.saved_at = level.ends_at - timedelta(seconds=1)

    response = client.get(f"/api/attempts/{attempt['id']}", headers=headers)
    assert response.status_code == 200
    assert response.json()["currentLevel"] == 2
    with sessions() as db:
        submission = db.scalar(select(LevelSubmission).where(LevelSubmission.attempt_id == attempt["id"]))
        assert submission.answers == {"q1": "saved-before-expiry"}
        next_level = db.scalar(select(AttemptLevel).where(AttemptLevel.attempt_id == attempt["id"], AttemptLevel.number == 2))
        assert next_level.duration_minutes == 20
        assert next_level.ends_at > next_level.started_at


def test_background_sweep_closes_expired_level(postgres_client):
    client, sessions = postgres_client
    token = auth_token(client)
    attempt = start_attempt(client, token)
    with sessions.begin() as db:
        level = db.scalar(select(AttemptLevel).where(AttemptLevel.attempt_id == attempt["id"], AttemptLevel.number == 1))
        level.ends_at = main.utc_now() - timedelta(seconds=31)

    main.expired_level_sweep()

    with sessions() as db:
        stored = db.get(Attempt, attempt["id"])
        assert stored.current_level == 2


def test_run_is_throttled_and_never_saves_as_answer(postgres_client):
    client, sessions = postgres_client
    token = auth_token(client)
    attempt = start_attempt(client, token)
    headers = {"Authorization": f"Bearer {token}"}
    path = f"/api/attempts/{attempt['id']}/run"
    payload = {"questionId": "q1", "code": "SELECT 1"}
    first = client.post(path, headers=headers, json=payload)
    second = client.post(path, headers=headers, json=payload)
    assert first.status_code == 200
    assert second.status_code == 503
    assert second.json()["error"]["code"] == "RUNNER_BUSY"
    with sessions() as db:
        assert db.scalar(select(func.count(Answer.id)).where(Answer.attempt_id == attempt["id"])) == 0


def test_other_students_attempt_is_not_found(postgres_client):
    client, _ = postgres_client
    owner_token = auth_token(client, "student-a")
    other_token = auth_token(client, "student-b")
    attempt = start_attempt(client, owner_token)
    response = client.get(
        f"/api/attempts/{attempt['id']}",
        headers={"Authorization": f"Bearer {other_token}"},
    )
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"


def test_attempt_replies_never_include_private_data_or_seed(postgres_client, monkeypatch):
    client, _ = postgres_client
    token = auth_token(client)
    seed_values = []
    private_canary = "private-data-canary"

    def fake_integrity(path, payload):
        if path == "/integrity/tasks":
            seed_values.append(payload["seed"])
            return {
                "levels": [
                    {
                        "number": number,
                        "minutes": [10, 20, 20][number - 1],
                        "public": {
                            "number": number,
                            "title": {"en": "Test", "hi": "परीक्षा"},
                            "instructions": {"en": "Do task.", "hi": "कार्य करें।"},
                            "dataset": {"tables": []},
                            "questions": [{"id": f"q{number}", "type": "sql", "prompt": {"en": "Test?", "hi": "परीक्षा?"}, "starterCode": "SELECT ", "points": 10}],
                        },
                        "private": {"canary": private_canary},
                    }
                    for number in range(1, 4)
                ]
            }
        return {"status": "ok", "stdout": "", "stderr": "", "tests": []}

    monkeypatch.setattr(main, "integrity_post_sync", fake_integrity)
    headers = {"Authorization": f"Bearer {token}"}
    start_response = client.post(
        "/api/attempts",
        headers=headers,
        json={"roleId": "data-analyst", "lang": "en", "consent": True},
    )
    attempt = start_response.json()
    replies = [start_response.json()]
    replies.append(client.get(f"/api/attempts/{attempt['id']}", headers=headers).json())
    replies.append(
        client.put(
            f"/api/attempts/{attempt['id']}/draft",
            headers=headers,
            json={"questionId": "q1", "value": "SELECT 1", "revision": 1},
        ).json()
    )
    replies.append(
        client.post(
            f"/api/attempts/{attempt['id']}/run",
            headers=headers,
            json={"questionId": "q1", "code": "SELECT 1"},
        ).json()
    )
    replies.append(
        client.post(
            f"/api/attempts/{attempt['id']}/levels/1/submit",
            headers=headers,
            json={"clientId": str(uuid4()), "answers": {"q1": "SELECT 1"}},
        ).json()
    )

    serialized = json.dumps(replies)
    assert seed_values and len(seed_values[0]) >= 64
    assert seed_values[0] not in serialized
    assert private_canary not in serialized


def test_draft_rejects_value_over_20kb(postgres_client):
    client, _ = postgres_client
    token = auth_token(client)
    attempt = start_attempt(client, token)
    response = client.put(
        f"/api/attempts/{attempt['id']}/draft",
        headers={"Authorization": f"Bearer {token}"},
        json={"questionId": "q1", "value": "x" * 20001, "revision": 1},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION"


def _submit_levels_until_viva(client: TestClient, token: str) -> dict:
    attempt = start_attempt(client, token)
    headers = {"Authorization": f"Bearer {token}"}
    for level_number, question_id in enumerate(("q1", "q2", "q3"), start=1):
        response = client.post(
            f"/api/attempts/{attempt['id']}/levels/{level_number}/submit",
            headers=headers,
            json={"clientId": str(uuid4()), "answers": {question_id: f"answer-{level_number}"}},
        )
        assert response.status_code == 200, response.text
    return attempt


def _process_task_to_completion(sessions, task_id: str) -> None:
    for _ in range(20):
        with sessions() as db:
            task = db.get(TasksQueue, task_id)
            if task is not None and task.status == "completed":
                return
        main.process_one_task()
    pytest.fail(f"Queued task {task_id} did not complete.")


def _process_task_until_attempted(sessions, task_id: str) -> None:
    for _ in range(20):
        with sessions() as db:
            task = db.get(TasksQueue, task_id)
            if task is not None and task.attempts >= 1:
                return
        main.process_one_task()
    pytest.fail(f"Queued task {task_id} was not attempted.")


def test_viva_lifecycle_scoring_idempotency_and_result_hiding(postgres_client):
    client, sessions = postgres_client
    token = auth_token(client)
    attempt = _submit_levels_until_viva(client, token)
    headers = {"Authorization": f"Bearer {token}"}

    with sessions() as db:
        queued = db.get(TasksQueue, f"create-viva-{attempt['id']}")
        assert queued.status == "queued"
    preparing = client.get(f"/api/attempts/{attempt['id']}/viva", headers=headers)
    assert preparing.json() == {"status": "preparing", "endsAt": None, "questions": [], "change": None}
    _process_task_to_completion(sessions, f"create-viva-{attempt['id']}")

    first_viva = client.get(f"/api/attempts/{attempt['id']}/viva", headers=headers)
    assert first_viva.status_code == 200
    first_body = first_viva.json()
    assert first_body["status"] == "questions"
    assert first_body["endsAt"] is not None
    assert first_body["questions"][0]["answered"] is False
    assert first_body["change"] is None
    assert client.get(f"/api/attempts/{attempt['id']}/viva", headers=headers).json()["endsAt"] == first_body["endsAt"]

    answer_request = {
        "clientId": str(uuid4()),
        "questionId": first_body["questions"][0]["id"],
        "text": "I grouped the records before summarizing.",
        "mode": "text",
    }
    answer_path = f"/api/attempts/{attempt['id']}/viva/answers"
    answer_response = client.post(answer_path, headers=headers, json=answer_request)
    assert answer_response.status_code == 200
    assert answer_response.json()["status"] == "change"
    assert answer_response.json()["change"]["startingCode"] == "answer-3"
    assert client.post(answer_path, headers=headers, json=answer_request).json()["status"] == "change"
    with sessions() as db:
        assert db.scalar(select(func.count(VivaAnswer.id))) == 1

    for _ in range(5):
        token_response = client.post(f"/api/attempts/{attempt['id']}/viva/realtime-token", headers=headers)
        assert token_response.status_code == 200
        assert token_response.json()["token"]
    limited = client.post(f"/api/attempts/{attempt['id']}/viva/realtime-token", headers=headers)
    assert limited.status_code == 409

    change_run = client.post(
        f"/api/attempts/{attempt['id']}/viva/run",
        headers=headers,
        json={"code": "changed answer"},
    )
    assert change_run.status_code == 200
    change_request = {"clientId": str(uuid4()), "code": "changed answer"}
    change_path = f"/api/attempts/{attempt['id']}/viva/change"
    submitted = client.post(change_path, headers=headers, json=change_request)
    assert submitted.status_code == 200
    assert submitted.json()["status"] == "scoring"
    assert client.post(change_path, headers=headers, json=change_request).json() == submitted.json()
    hidden_result = client.get(f"/api/attempts/{attempt['id']}/result", headers=headers).json()
    assert hidden_result["total"] is None
    assert hidden_result["breakdown"] == []
    assert hidden_result["feedback"] == []

    _process_task_to_completion(sessions, f"evaluate-{attempt['id']}")
    visible_result = client.get(f"/api/attempts/{attempt['id']}/result", headers=headers).json()
    assert visible_result["status"] == "passed"
    assert visible_result["total"] == 74
    main.evaluate_attempt_task(attempt["id"])
    with sessions() as db:
        assert db.scalar(select(func.count(Score.id))) == 1
        assert db.scalar(select(func.count(Flag.id))) == 0
        assert db.scalar(select(func.count(Review.id))) == 0


def test_event_deduplication_and_snapshot_jpeg_sanitization(postgres_client):
    client, sessions = postgres_client
    token = auth_token(client)
    attempt = start_attempt(client, token)
    headers = {"Authorization": f"Bearer {token}"}
    client_id = uuid4()
    event = {
        "clientId": str(client_id),
        "type": "tab_hidden",
        "at": main.utc_now().isoformat(),
        "level": 1,
        "details": {"seconds": 12},
    }
    response = client.post(
        f"/api/attempts/{attempt['id']}/events",
        headers=headers,
        json={"events": [event, event]},
    )
    assert response.status_code == 200
    assert response.json()["accepted"] == [str(client_id), str(client_id)]
    with sessions() as db:
        stored_event = db.scalar(select(Event).where(Event.client_id == client_id))
        assert stored_event.received_at is not None
        assert db.scalar(select(func.count(Event.id))) == 1

    invalid = client.post(
        f"/api/attempts/{attempt['id']}/events",
        headers=headers,
        json={"events": [{**event, "details": {"seconds": "12"}}]},
    )
    assert invalid.status_code == 422

    fake_jpeg = client.post(
        f"/api/attempts/{attempt['id']}/events/{client_id}/snapshot",
        headers=headers,
        files={"file": ("frame.jpg", b"\xff\xd8not-an-image", "image/jpeg")},
    )
    assert fake_jpeg.status_code == 422
    oversized = client.post(
        f"/api/attempts/{attempt['id']}/events/{client_id}/snapshot",
        headers=headers,
        files={"file": ("frame.jpg", b"x" * (100 * 1024 + 1), "image/jpeg")},
    )
    assert oversized.status_code == 422

    image_data = io.BytesIO()
    image = Image.new("RGB", (3, 3), color="red")
    exif = Image.Exif()
    exif[0x010E] = "metadata must be removed"
    image.save(image_data, format="JPEG", exif=exif)
    uploaded = client.post(
        f"/api/attempts/{attempt['id']}/events/{client_id}/snapshot",
        headers=headers,
        files={"file": ("not-a-jpeg-name.png", image_data.getvalue(), "image/png")},
    )
    assert uploaded.status_code == 200
    repeated = client.post(
        f"/api/attempts/{attempt['id']}/events/{client_id}/snapshot",
        headers=headers,
        files={"file": ("frame.jpg", image_data.getvalue(), "image/jpeg")},
    )
    assert repeated.json() == uploaded.json()
    with sessions() as db:
        snapshot = db.get(Snapshot, uploaded.json()["snapshotId"])
        saved_event = db.scalar(select(Event).where(Event.client_id == client_id))
        cleaned_image = Image.open(io.BytesIO(snapshot.content))
        assert cleaned_image.format == "JPEG"
        assert not cleaned_image.getexif()
        assert saved_event.snapshot_id == uploaded.json()["snapshotId"]


def test_queue_retries_integrity_failure_and_recovers_expired_lease(postgres_client, monkeypatch):
    client, sessions = postgres_client
    token = auth_token(client)
    attempt = _submit_levels_until_viva(client, token)
    actual_integrity = main.integrity_post_sync

    def unavailable(path, payload):
        if path == "/integrity/viva":
            raise main.IntegrityUnavailable("Integrity service unavailable.")
        return actual_integrity(path, payload)

    monkeypatch.setattr(main, "integrity_post_sync", unavailable)
    _process_task_until_attempted(sessions, f"create-viva-{attempt['id']}")
    with sessions.begin() as db:
        job = db.get(TasksQueue, f"create-viva-{attempt['id']}")
        assert job.attempts == 1
        assert job.status == "queued"
        job.available_at = main.utc_now() - timedelta(seconds=1)

    monkeypatch.setattr(main, "integrity_post_sync", actual_integrity)
    _process_task_to_completion(sessions, f"create-viva-{attempt['id']}")
    with sessions() as db:
        job = db.get(TasksQueue, f"create-viva-{attempt['id']}")
        assert job.status == "completed"
        assert db.scalar(select(Viva).where(Viva.attempt_id == attempt["id"])) is not None

    with sessions.begin() as db:
        job = db.get(TasksQueue, f"create-viva-{attempt['id']}")
        for other in db.scalars(
            select(TasksQueue).where(TasksQueue.id != f"create-viva-{attempt['id']}")
        ).all():
            other.status = "completed"
        job.status = "running"
        job.attempts = 1
        job.locked_at = main.utc_now() - timedelta(minutes=2)
    recovered = task_queue.claim_task()
    assert recovered is not None
    assert recovered.id == f"create-viva-{attempt['id']}"
    assert recovered.attempts == 2


def test_timeout_enters_scoring_and_stays_hidden_while_integrity_is_down(postgres_client, monkeypatch):
    client, sessions = postgres_client
    token = auth_token(client)
    attempt = _submit_levels_until_viva(client, token)
    headers = {"Authorization": f"Bearer {token}"}
    _process_task_to_completion(sessions, f"create-viva-{attempt['id']}")
    assert client.get(f"/api/attempts/{attempt['id']}/viva", headers=headers).json()["status"] == "questions"
    with sessions.begin() as db:
        db.get(Attempt, attempt["id"]).ends_at = main.utc_now() - timedelta(seconds=1)
        viva = db.scalar(select(Viva).where(Viva.attempt_id == attempt["id"]))
        viva.ends_at = main.utc_now() - timedelta(seconds=1)

    timed_out = client.get(f"/api/attempts/{attempt['id']}/result", headers=headers)
    assert timed_out.status_code == 200
    assert timed_out.json()["status"] == "scoring"
    assert timed_out.json()["total"] is None

    actual_integrity = main.integrity_post_sync

    def unavailable(path, payload):
        if path == "/integrity/evaluate":
            raise main.IntegrityUnavailable("Integrity service unavailable.")
        return actual_integrity(path, payload)

    monkeypatch.setattr(main, "integrity_post_sync", unavailable)
    _process_task_until_attempted(sessions, f"evaluate-{attempt['id']}")
    with sessions.begin() as db:
        attempt_row = db.get(Attempt, attempt["id"])
        job = db.get(TasksQueue, f"evaluate-{attempt['id']}")
        assert attempt_row.status == "scoring"
        assert job.status == "queued"
        job.available_at = main.utc_now() - timedelta(seconds=1)

    monkeypatch.setattr(main, "integrity_post_sync", actual_integrity)
    _process_task_to_completion(sessions, f"evaluate-{attempt['id']}")
    result = client.get(f"/api/attempts/{attempt['id']}/result", headers=headers).json()
    assert result["status"] == "passed"
    assert result["total"] == 74


def test_needs_review_keeps_score_hidden_and_creates_one_review(postgres_client, monkeypatch):
    client, sessions = postgres_client
    token = auth_token(client)
    attempt = _submit_levels_until_viva(client, token)
    headers = {"Authorization": f"Bearer {token}"}
    _process_task_to_completion(sessions, f"create-viva-{attempt['id']}")
    viva = client.get(f"/api/attempts/{attempt['id']}/viva", headers=headers).json()
    answer_request = {
        "clientId": str(uuid4()),
        "questionId": viva["questions"][0]["id"],
        "text": "I checked the totals against the source.",
        "mode": "text",
    }
    client.post(f"/api/attempts/{attempt['id']}/viva/answers", headers=headers, json=answer_request)
    client.post(
        f"/api/attempts/{attempt['id']}/viva/change",
        headers=headers,
        json={"clientId": str(uuid4()), "code": "changed answer"},
    )
    actual_integrity = main.integrity_post_sync

    def flagged(path, payload):
        result = actual_integrity(path, payload)
        if path == "/integrity/evaluate":
            result["needsReview"] = True
            result["flags"] = [
                {
                    "code": "GOOD_WORK_WEAK_EXPLANATION",
                    "severity": "strong",
                    "reason": {"en": "Review evidence.", "hi": "साक्ष्य की समीक्षा करें।"},
                    "evidence": {"level": 3, "at": main.utc_now().isoformat()},
                }
            ]
        return result

    monkeypatch.setattr(main, "integrity_post_sync", flagged)
    _process_task_to_completion(sessions, f"evaluate-{attempt['id']}")
    hidden = client.get(f"/api/attempts/{attempt['id']}/result", headers=headers).json()
    assert hidden["status"] == "under_review"
    assert hidden["total"] is None
    assert hidden["breakdown"] == []
    assert hidden["feedback"] == []
    main.evaluate_attempt_task(attempt["id"])
    with sessions() as db:
        assert db.scalar(select(func.count(Review.id))) == 1
        assert db.scalar(select(func.count(Flag.id))) == 1


def test_viva_question_timeout_and_realtime_token_permissions(postgres_client, monkeypatch):
    client, sessions = postgres_client
    token = auth_token(client, "student-a")
    other_token = auth_token(client, "student-b")
    attempt = start_attempt(client, token)
    headers = {"Authorization": f"Bearer {token}"}
    outside = client.post(f"/api/attempts/{attempt['id']}/viva/realtime-token", headers=headers)
    assert outside.status_code == 409
    assert outside.json()["error"]["code"] == "WRONG_STATE"

    attempt = _submit_levels_until_viva(client, token)
    _process_task_to_completion(sessions, f"create-viva-{attempt['id']}")
    viva_path = f"/api/attempts/{attempt['id']}/viva"
    first = client.get(viva_path, headers=headers).json()
    assert first["status"] == "questions"
    with sessions() as db:
        viva = db.scalar(select(Viva).where(Viva.attempt_id == attempt["id"]))
        start_time = viva.started_at
    monkeypatch.setattr(main, "utc_now", lambda: start_time + timedelta(seconds=76))
    timed_out = client.get(viva_path, headers=headers).json()
    assert timed_out["status"] == "change"
    assert timed_out["change"] is not None

    token_response = client.post(
        f"/api/attempts/{attempt['id']}/viva/realtime-token",
        headers=headers,
    )
    assert token_response.status_code == 200
    forbidden = client.post(
        f"/api/attempts/{attempt['id']}/viva/realtime-token",
        headers={"Authorization": f"Bearer {other_token}"},
    )
    assert forbidden.status_code == 404
    with sessions() as db:
        viva = db.scalar(select(Viva).where(Viva.attempt_id == attempt["id"]))
        assert viva.realtime_token_count == 1


def test_queue_marks_eighth_failure_stuck_and_restart_command(postgres_client, capsys):
    _, sessions = postgres_client
    task_id = "test-restart-stuck"
    with sessions.begin() as db:
        task_queue.enqueue_task(db, "unsupported_test_task", {}, task_id)
        db.commit()

    for _ in range(8):
        with sessions.begin() as db:
            task = db.get(TasksQueue, task_id)
            task.available_at = main.utc_now() - timedelta(seconds=1)
            for other in db.scalars(
                select(TasksQueue).where(TasksQueue.id != task_id)
            ).all():
                other.status = "completed"
        task_queue.process_one_task()

    with sessions() as db:
        task = db.get(TasksQueue, task_id)
        assert task.status == "stuck"
        assert task.attempts == 8
    worker.list_stuck()
    assert task_id in capsys.readouterr().out

    worker.restart_stuck(task_id)
    with sessions() as db:
        task = db.get(TasksQueue, task_id)
        assert task.status == "queued"
        assert task.attempts == 0
        assert task.locked_at is None


def test_queue_closes_expired_attempt_and_expires_invites(postgres_client):
    client, sessions = postgres_client
    token = auth_token(client)
    attempt = start_attempt(client, token)
    expired_at = main.utc_now() - timedelta(seconds=31)
    with sessions.begin() as db:
        db.get(Attempt, attempt["id"]).ends_at = expired_at
        level = db.scalar(
            select(AttemptLevel).where(
                AttemptLevel.attempt_id == attempt["id"],
                AttemptLevel.number == 1,
            )
        )
        level.ends_at = expired_at
        db.add(
            Invite(
                id="invite-worker-expiry",
                job_id="job-1",
                candidate_code="C-7K2M",
                employer_id="employer-1",
                status="pending",
                sent_at=expired_at - timedelta(hours=1),
                expires_at=expired_at,
            )
        )

    task_queue.enqueue_due_tasks()
    _process_task_to_completion(sessions, f"close-expired-{attempt['id']}-1")
    with sessions() as db:
        expire_task = db.scalar(
            select(TasksQueue).where(TasksQueue.type == "expire_invites").order_by(TasksQueue.id.desc())
        )
        assert expire_task is not None
        expire_task_id = expire_task.id
    _process_task_to_completion(sessions, expire_task_id)
    with sessions() as db:
        assert db.get(Attempt, attempt["id"]).current_level == 2
        assert db.get(Invite, "invite-worker-expiry").status == "expired"
