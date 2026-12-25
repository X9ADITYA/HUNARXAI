"""Live code test routes: ownership, server time and recording storage."""
from datetime import timedelta

import pytest

from app import live_test
from app.config import get_settings
from app.models import LiveTest
from tests.test_postgres_prompt2 import TEST_DATABASE_URL, auth_token, postgres_client  # noqa: F401

pytestmark = pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is required")

STEP = {"id": "point-param", "kind": "point", "seconds": 5, "prompt": {"en": "Point.", "hi": "दिखाइए।"}}


def fake_integrity(path, payload, timeout=10):
    if path == "/integrity/live/hear":
        return {"text": "my voice is clear", "source": "sarvam"}
    if path == "/integrity/live/review":
        return {"flags": [], "aiReviewed": False, "needsReview": False}
    if path == "/integrity/live/steps":
        return {"public": {"code": "def f(a):\n    pass\n", "steps": [STEP]}, "private": {"secret": "1:6"}}
    if path == "/integrity/live/check":
        return {"passed": payload["answer"].get("target") == "1:6"}
    return {"token": "auth_tokens/x", "model": "m", "expiresAt": "2027-01-01T00:00:00Z"}


@pytest.fixture
def setup(postgres_client, monkeypatch, tmp_path):  # noqa: F811
    client, sessions = postgres_client
    monkeypatch.setattr(live_test, "integrity_post_sync", fake_integrity)
    monkeypatch.setattr(live_test, "SessionLocal", sessions)
    monkeypatch.setattr(get_settings(), "upload_dir", str(tmp_path))
    student = {"Authorization": "Bearer " + auth_token(client)}
    started = client.post("/api/live-tests", headers=student, json={"lang": "en", "consent": True})
    assert started.status_code == 200
    assert "secret" not in started.text
    return client, sessions, student, "/api/live-tests/" + started.json()["id"], tmp_path


def test_answer_needs_an_open_step_and_is_marked_by_the_server(setup):
    client, _, student, root, _ = setup
    answer = root + "/steps/point-param/answer"
    assert client.post(answer, headers=student, json={"target": "1:6"}).status_code == 409
    assert client.post(root + "/steps/point-param/open", headers=student).json() == {"seconds": 5}
    assert client.post(answer, headers=student, json={"target": "1:0"}).json() == {"passed": False}
    assert client.post(answer, headers=student, json={"target": "1:6"}).json() == {"passed": True}


def test_a_late_answer_does_not_count(setup):
    client, sessions, student, root, _ = setup
    client.post(root + "/steps/point-param/open", headers=student)
    with sessions() as db:
        row = db.get(LiveTest, root.rsplit("/", 1)[1])
        step = dict(row.steps["point-param"])
        step["openedAt"] = (live_test._parse(step["openedAt"]) - timedelta(seconds=30)).isoformat()
        row.steps = {"point-param": step}
        db.commit()
    assert client.post(root + "/steps/point-param/answer", headers=student, json={"target": "1:6"}).json() == {"passed": False}


def test_a_step_closes_once_a_later_one_has_started(setup):
    client, sessions, student, root, _ = setup
    with sessions() as db:
        row = db.get(LiveTest, root.rsplit("/", 1)[1])
        row.public = {**row.public, "steps": [STEP, {**STEP, "id": "point-total"}]}
        db.commit()
    assert client.post(root + "/steps/point-param/open", headers=student).status_code == 200
    assert client.post(root + "/steps/point-param/open", headers=student).status_code == 200  # heard again
    assert client.post(root + "/steps/point-total/open", headers=student).status_code == 200
    assert client.post(root + "/steps/point-param/open", headers=student).status_code == 409


def test_recording_is_joined_in_order_and_only_the_owner_may_write(setup):
    client, _, student, root, folder = setup
    for seq, piece in ((1, b"two"), (0, b"one"), (1, b"two")):
        assert client.put(f"{root}/recording/{seq}", headers={**student, "Content-Type": "application/octet-stream"}, content=piece).status_code == 200
    other = {"Authorization": "Bearer " + auth_token(client, "student-b")}
    assert client.put(root + "/recording/2", headers={**other, "Content-Type": "application/octet-stream"}, content=b"x").status_code == 403
    assert client.put(root + "/recording/2", headers={"Content-Type": "application/octet-stream"}, content=b"x").status_code == 401
    done = client.post(root + "/finish", headers=student, json={"chunks": 3}).json()
    assert done["recording"] == {"bytes": 6, "missing": 1}
    assert next(folder.rglob("recording.webm")).read_bytes() == b"onetwo"
    assert client.put(root + "/recording/2", headers={**student, "Content-Type": "application/octet-stream"}, content=b"x").status_code == 409


def test_repeated_log_entries_are_stored_once(setup):
    client, sessions, student, root, _ = setup
    entry = {"seq": 0, "t": 1, "type": "camera_on"}
    for _ in range(2):
        assert client.post(root + "/events", headers=student, json={"events": [entry]}).status_code == 200
    with sessions() as db:
        assert db.get(LiveTest, root.rsplit("/", 1)[1]).events == [entry]


def test_a_sentence_is_written_down_a_limited_number_of_times(setup):
    client, _, student, root, _ = setup
    wav = {**student, "Content-Type": "audio/wav"}
    assert client.post(root + "/hear", headers=wav, content=b"RIFF").json() == {"text": "my voice is clear"}
    assert client.post(root + "/hear", headers=wav, content=b"x" * 600_000).status_code == 422
    for _ in range(live_test.MAX_HEARS - 1):
        assert client.post(root + "/hear", headers=wav, content=b"RIFF").status_code == 200
    assert client.post(root + "/hear", headers=wav, content=b"RIFF").status_code == 409


def test_a_long_chat_does_not_make_the_answer_late(setup):
    client, sessions, student, root, _ = setup
    client.post(root + "/steps/point-param/open", headers=student)
    with sessions() as db:
        row = db.get(LiveTest, root.rsplit("/", 1)[1])
        step = dict(row.steps["point-param"])
        step["openedAt"] = (live_test._parse(step["openedAt"]) - timedelta(seconds=100)).isoformat()
        row.steps = {"point-param": step}
        db.commit()
    answer = {"target": "1:6", "pausedSeconds": 98}
    assert client.post(root + "/steps/point-param/answer", headers=student, json=answer).json() == {"passed": True}
