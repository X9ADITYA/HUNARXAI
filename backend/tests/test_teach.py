"""Teach the AI routes: ownership, limits, fallbacks and the report."""
import pytest

from app import teach
from app.config import get_settings
from app.integrity_client import IntegrityUnavailable
from app.results import discussion_state
from tests.test_postgres_prompt2 import TEST_DATABASE_URL, auth_token, postgres_client  # noqa: F401

pytestmark = pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is required")

WEBM = {"Content-Type": "video/webm"}
REPORT = {"score": 70, "explained": ["the loop"], "mistakes": [], "missed": ["empty list"]}


@pytest.fixture
def world(postgres_client, monkeypatch, tmp_path):  # noqa: F811
    client, sessions = postgres_client
    calls, down = [], set()

    def fake(path, payload, timeout=10):
        name = path.rsplit("/", 1)[1]
        calls.append(name)
        if name in down:
            raise IntegrityUnavailable("down")
        return {"doubt": {"heard": "it adds", "question": "Why?"}, "hear": {"heard": "because"}, "report": REPORT}[name]

    monkeypatch.setattr(teach, "integrity_post_sync", fake)
    monkeypatch.setattr(teach, "SessionLocal", sessions)
    monkeypatch.setattr(get_settings(), "upload_dir", str(tmp_path))
    head = {"Authorization": "Bearer " + auth_token(client)}
    started = client.post("/api/teach", headers=head, json={"topicId": "py-average", "lang": "en", "consent": True})
    assert started.status_code == 200, started.text
    return client, head, "/api/teach/" + started.json()["id"], tmp_path, calls, down


def test_a_whole_session(world):
    client, head, root, folder, calls, _ = world
    assert len(client.get("/api/teach/topics", headers=head).json()) == 3
    events = {"events": [{"t": 5, "type": "code", "data": {"value": "x"}}]}
    for _ in range(2):
        assert client.post(root + "/events", headers=head, json=events).json() == {"accepted": 1}
    step = root + "/steps/1"
    assert client.post(step + "/answer", headers=head, data={"text": "early"}).status_code == 409
    sound = {"audio": ("a.webm", b"s" * (1536 * 1024), "audio/webm")}
    for _ in range(2):  # a retry asks the AI once
        reply = client.post(step + "/doubt", headers=head, files=sound, data={"code": "c", "notes": "n", "output": "4"})
        assert reply.json() == {"heard": "it adds", "question": "Why?"}, reply.text
    assert calls == ["doubt"]
    reply = client.post(step + "/answer", headers=head, files={"audio": ("a.webm", b"s", "audio/webm")}, data={"text": "typed"})
    assert reply.json() == {"heard": "because"}, reply.text
    for seq, data in enumerate((b"ab", b"cd")):
        assert client.put(f"{root}/recording/{seq}", headers={**head, **WEBM}, content=data).json() == {"seq": seq}
    done = client.post(root + "/finish", headers=head, json={"chunks": 2})
    assert done.status_code == 200, done.text
    session = client.get(root, headers=head).json()
    assert session["status"] == "ready" and session["report"] == REPORT
    assert session["steps"][0]["answer"] == "typed\nbecause" and len(session["steps"]) == 3
    assert (folder / "teach" / session["id"] / "recording.webm").read_bytes() == b"abcd"
    assert client.get("/api/teach", headers=head).json()[0]["score"] == 70
    assert client.post(root + "/events", headers=head, json=events).status_code == 409
    client.post(root + "/finish", headers=head, json={"chunks": 2})
    assert calls.count("report") == 1


def test_a_finished_lesson_gives_the_badge_only_when_every_step_was_explained(world, postgres_client):  # noqa: F811
    client, head, root, _, _, _ = world
    said = "it adds all the numbers and divides by how many there are"
    with postgres_client[1]() as db:
        def state():
            db.rollback()
            return discussion_state(db, "student-a")

        for n in (1, 2, 3):
            client.post(f"{root}/steps/{n}/doubt", headers=head, data={"code": "c"})
            client.post(f"{root}/steps/{n}/answer", headers=head, data={"text": said})
        assert state() == "not_passed"  # not finished yet
        client.post(root + "/finish", headers=head, json={"chunks": 0})
        assert state() == "passed"
        assert discussion_state(db, "student-b") == "not_passed"


def test_a_lesson_with_too_few_words_gives_no_badge(world, postgres_client):  # noqa: F811
    client, head, root, _, _, _ = world
    for n in (1, 2):
        client.post(f"{root}/steps/{n}/doubt", headers=head, data={"code": "c", "notes": "word " * 20})
    client.post(root + "/finish", headers=head, json={"chunks": 0})
    with postgres_client[1]() as db:
        assert discussion_state(db, "student-a") == "not_passed"


def test_when_the_ai_is_down_the_session_is_kept(world):
    client, head, root, _, _, down = world
    down.update({"doubt", "hear", "report"})
    reply = client.post(root + "/steps/2/doubt", headers=head, data={"code": "c"}).json()
    assert reply == {"heard": "", "question": teach.FIXED_QUESTIONS["en"][1]}
    client.post(root + "/steps/2/answer", headers=head, data={"text": "mine"})
    client.post(root + "/finish", headers=head, json={"chunks": 0})
    session = client.get(root, headers=head).json()
    assert session["status"] == "failed" and session["report"] is None
    assert session["steps"][1]["answer"] == "mine"


def test_only_the_owner_and_only_within_limits(world):
    client, head, root, _, _, _ = world
    other = {"Authorization": "Bearer " + auth_token(client, "student-b")}
    boss = {"Authorization": "Bearer " + auth_token(client, "employer-1")}
    for who in (other, boss):
        assert client.get(root, headers=who).status_code == 403
        assert client.post(root + "/steps/1/doubt", headers=who, data={"code": "c"}).status_code == 403
        assert client.put(root + "/recording/0", headers={**who, **WEBM}, content=b"x").status_code == 403
        assert client.post(root + "/finish", headers=who, json={"chunks": 0}).status_code == 403
    assert client.get("/api/teach", headers=other).json() == []
    assert client.get("/api/teach/teach_" + "0" * 32, headers=head).status_code == 404
    big = {"audio": ("a.webm", b"s" * (2 * 1024 * 1024 + 1), "audio/webm")}
    assert client.post(root + "/steps/1/doubt", headers=head, files=big).status_code == 422
    assert client.post(root + "/steps/4/doubt", headers=head, data={"code": "c"}).status_code == 422
    body = {"topicId": "py-average", "lang": "en", "consent": False}
    assert client.post("/api/teach", headers=head, json=body).status_code == 422
