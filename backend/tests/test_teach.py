"""Teach the AI routes: ownership, limits, fallbacks and the report."""
import base64

import pytest

from app import teach
from app.config import get_settings
from app.integrity_client import IntegrityUnavailable
from app.results import discussion_state
from tests.test_postgres_prompt2 import TEST_DATABASE_URL, auth_token, postgres_client  # noqa: F401

pytestmark = pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is required")

WEBM = {"Content-Type": "video/webm"}
REPORT = {"score": 70, "explained": ["the loop"], "mistakes": [], "missed": ["empty list"], "noticed": ["pointed at the loop"]}
VOICE = base64.b64encode(b"voice").decode()
SPOKEN = {"heard": "it adds", "question": "Why?", "audio": VOICE, "audioType": "audio/mpeg"}


@pytest.fixture
def world(postgres_client, monkeypatch, tmp_path):  # noqa: F811
    client, sessions = postgres_client
    calls, down = [], set()

    def fake(path, payload, timeout=10):
        name = path.rsplit("/", 1)[1]
        calls.append(name)
        if name in down:
            raise IntegrityUnavailable("down")
        return {"doubt": {"heard": "it adds", "question": "Why?", "audioBase64": VOICE, "audioType": "audio/mpeg"}, "hear": {"heard": "because"}, "report": REPORT}[name]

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
        assert reply.json() == SPOKEN, reply.text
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
    assert reply == {"heard": "", "question": teach.FIXED_QUESTIONS["en"][1], "audio": "", "audioType": ""}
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


def ev(t, type, **data):
    return {"t": t, "type": type, "data": data}


CODE = "def average(numbers):\n    return sum(numbers) / len(numbers)\n"
LESSON = [
    ev(1000, "step", n=1), ev(1000, "code", value=CODE),
    ev(3000, "pointer", x=0, y=0, area="code", line=1), ev(3200, "pointer", x=0, y=0, area="code", line=2),
    ev(5000, "pointer", x=0, y=0, area="code", line=2), ev(6200, "pointer", x=0, y=0, area="notes"),
    ev(7000, "select", start=1, end=3, text="len"), ev(7300, "select", start=1, end=9, text="len(numbers)"),
    ev(9000, "notes", value="a"), ev(9500, "notes", value="adds all"),
    ev(15000, "code", value=CODE.replace("len", "le")), ev(16000, "code", value=CODE.replace("len(numbers)", "2")),
    ev(20000, "run", output="6.0\n"),
    ev(30000, "step", n=1, phase="answer"), ev(32000, "pointer", area="code", line=2), ev(34000, "run", output=None),
    ev(40000, "step", n=2, phase="teach"), ev(41000, "run", output="other step"),
]


def test_the_timeline_of_one_phase():
    assert teach.timeline(LESSON, 1, "teach").split("\n") == [
        "2s pointed at line 2 for 3s: return sum(numbers) / len(numbers)",
        '6s highlighted "len(numbers)"',
        "8s wrote in the notes: adds all",
        "14s changed the code, line 2: return sum(numbers) / 2",
        "19s ran the code, output: 6.0",
    ]
    assert teach.timeline(LESSON, 1, "answer") == "2s pointed at line 2 for 2s: return sum(numbers) / 2\n4s ran the code"
    assert teach.timeline(LESSON, 3, "teach") == "" == teach.timeline([], 1, "teach")


def test_the_timeline_survives_junk_and_stays_short():
    junk = [None, True, -1, 10**30, 1.5, "", "x\ud800\x00", [], [1], {}, {"a": [None]}]
    events = [ev(0, "step", n=1), None, {}, {"t": "1", "type": "run", "data": {}}, {"t": 1, "type": "run", "data": 3}]
    for i, bad in enumerate(junk):
        for kind in ("pointer", "select", "code", "notes", "run"):
            keys = ("x", "area", "line", "text", "value", "output", "start")
            events += [ev(i * 5000, kind, **dict.fromkeys(keys, bad)), ev(i * 5000 + 9, kind),
                       ev(i * 5000 + 20, "pointer", area="code", line=bad)]
    assert "ran the code" in teach.timeline(events, 1, "teach")
    for bad in junk:
        teach.timeline(events + [ev(90_000, "step", n=bad, phase=bad), ev(90_001, "run")], 1, "answer")
    long = [ev(0, "step", n=1)] + [ev(i * 1000, "run", output=f"{i} " + "y" * 200) for i in range(1, 1000)]
    text = teach.timeline(long, 1, "teach")
    assert 2000 < len(text) <= 3000 and text.startswith("1s ") and "\n999s ran" in text and "\n4" in text


def capture(monkeypatch, answer):
    sent = []

    def fake(path, payload, timeout=10):
        sent.append((path.rsplit("/", 1)[1], payload, timeout))
        return answer(path, payload)

    monkeypatch.setattr(teach, "integrity_post_sync", fake)
    return sent


def test_the_actions_and_the_video_go_to_the_ai(world, monkeypatch):
    client, head, root, folder, _, _ = world
    sent = capture(monkeypatch, lambda path, _: REPORT if path.endswith("report") else
                   {"heard": "", "question": "Why?", "audioBase64": VOICE, "audioType": "audio/mpeg"})
    assert client.post(root + "/events", headers=head, json={"events": LESSON}).status_code == 200
    client.post(root + "/steps/1/doubt", headers=head, data={"code": "c"})
    assert sent[0][1]["actions"] == teach.timeline(LESSON, 1, "teach") != ""
    client.put(root + "/recording/0", headers={**head, **WEBM}, content=b"film")
    client.post(root + "/finish", headers=head, json={"chunks": 1})
    name, body, timeout = sent[1]
    assert (name, timeout, len(sent)) == ("report", 200, 2)
    assert base64.b64decode(body["videoBase64"]) == b"film" and body["videoType"] == "video/webm"
    assert body["steps"][0]["actions"] == sent[0][1]["actions"]
    assert body["steps"][0]["answerActions"] == teach.timeline(LESSON, 1, "answer") != ""
    session = client.get(root, headers=head).json()
    assert session["report"]["noticed"] == REPORT["noticed"]
    assert set(session["steps"][0]) == {"n", "title", "heard", "code", "notes", "output", "question", "answer"}
    assert (folder / "teach" / session["id"] / "doubt-1.bin").read_bytes() == b"voice"


@pytest.mark.parametrize("too_large", [False, True])
def test_the_report_is_written_without_the_video(world, monkeypatch, too_large):
    client, head, root, _, _, _ = world

    def answer(_, payload):
        if payload["videoBase64"]:
            raise IntegrityUnavailable("too slow")
        return {key: value for key, value in REPORT.items() if key != "noticed"}

    sent = capture(monkeypatch, answer)
    if too_large:
        monkeypatch.setattr(teach, "MAX_VIDEO_BASE64", 7)
    client.put(root + "/recording/0", headers={**head, **WEBM}, content=b"film")
    client.post(root + "/finish", headers=head, json={"chunks": 1})
    session = client.get(root, headers=head).json()
    assert session["status"] == "ready" and session["report"]["noticed"] == []
    assert [(bool(body["videoBase64"]), body["videoType"], timeout) for _, body, timeout in sent] == (
        [(False, "", 200)] if too_large else [(True, "video/webm", 200), (False, "", 120)])


@pytest.mark.parametrize("sound", [{}, {"audioBase64": "%%%", "audioType": "audio/mpeg"}, {"audioBase64": 5, "audioType": None},
                                   {"audioBase64": VOICE, "audioType": "text/html"},
                                   {"audioBase64": base64.b64encode(b"s" * (2 * 1024 * 1024 + 1)).decode(), "audioType": "audio/wav"}])
def test_an_unusable_sound_leaves_the_text(world, monkeypatch, sound):
    client, head, root, _, _, _ = world
    capture(monkeypatch, lambda *_: {"heard": "", "question": "Why?", **sound})
    for _ in range(2):
        reply = client.post(root + "/steps/1/doubt", headers=head, data={"code": "c"}).json()
        assert reply == {"heard": "", "question": "Why?", "audio": "", "audioType": ""}


def test_every_attempt_at_the_answer_is_one_phase():
    events = [ev(0, "step", n=1), ev(1000, "run", output="lesson"),
              ev(10_000, "step", n=1, phase="answer"), ev(11_000, "notes", value="first try"),
              ev(20_000, "step", n=1, phase="answer"), ev(22_000, "run", output="again"),
              ev(30_000, "step", n=2, phase="teach"), ev(31_000, "run", output="next step")]
    assert teach.timeline(events, 1, "answer") == "1s wrote in the notes: first try\n12s ran the code, output: again"
