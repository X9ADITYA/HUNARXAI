"""Peer teaching routes: joining, the room, call signals, audio and reports."""
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier

import pytest
from sqlalchemy import func, select

from app import peer
from app import peer_plan as rules
from app.clock import utc_now
from app.config import get_settings
from app.integrity_client import IntegrityUnavailable, _fake_response
from app.models import PeerAudio, PeerGroup, PeerMember, PeerSession, PeerVideo, User
from tests.test_postgres_prompt2 import TEST_DATABASE_URL, auth_token, postgres_client  # noqa: F401

pytestmark = pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is required")

STUDENTS = ["student-a", "student-b", "student-c", "student-d"]
WEBM = {"Content-Type": "audio/webm"}


class World:
    """A clock, an integrity service and signed-in people."""

    def __init__(self, client, sessions):
        self.client, self.sessions = client, sessions
        self.now = utc_now()
        self.calls, self.down = [], set()
        self.heads = {name: {"Authorization": "Bearer " + auth_token(client, name)} for name in [*STUDENTS, "reviewer-1", "employer-1"]}

    def integrity(self, path, payload, timeout=10):
        self.calls.append((path.rsplit("/", 1)[1], payload))
        if self.calls[-1][0] in self.down:
            raise IntegrityUnavailable("down")
        return _fake_response(path, payload)

    def names(self):
        return [name for name, _ in self.calls]

    def post(self, who, path, body=None):
        return self.client.post(f"/api/peer/sessions{path}", headers=self.heads[who], json=body)

    def get(self, who, path):
        return self.client.get(f"/api/peer/{path}", headers=self.heads[who])

    def session(self, joiners=STUDENTS, pace="full"):
        starts = self.now + timedelta(minutes=5)
        made = self.post("reviewer-1", "", {"track": "web", "startsAt": starts.isoformat(), "pace": pace})
        assert made.status_code == 200, made.text
        self.root = "/" + made.json()["id"]
        for who in joiners:
            assert self.post(who, self.root + "/join", {"consent": True, "lang": "en"}).status_code == 200
        self.starts = starts
        return self.root

    def room(self, who, after=0):
        reply = self.post(who, self.root + "/room", {"after": after})
        assert reply.status_code == 200, reply.text
        return reply.json()

    def live(self, joiners=STUDENTS):
        """Checks everyone in, in order, and starts the test."""
        self.session(joiners)
        for who in joiners:
            self.now += timedelta(seconds=1)
            assert self.room(who)["status"] == "waiting"
        self.now = self.starts
        for who in joiners:
            self.now -= timedelta(seconds=1)
            self.room(who)
        self.now = self.starts
        return self.room(joiners[0])

    def go(self, index, seconds=0):
        with self.sessions() as db:
            plan = db.scalar(select(PeerGroup.plan))
        self.now = rules.starts(plan[index]) + timedelta(seconds=seconds)

    def audio(self, who, phase, seq, data=b"sound"):
        return self.client.put(f"/api/peer/sessions{self.root}/audio/{phase}/{seq}", headers={**self.heads[who], **WEBM}, content=data)


@pytest.fixture
def world(postgres_client, monkeypatch, tmp_path):  # noqa: F811
    client, sessions = postgres_client
    made = World(client, sessions)
    monkeypatch.setattr(peer, "integrity_post_sync", made.integrity)
    monkeypatch.setattr(peer, "SessionLocal", sessions)
    monkeypatch.setattr(peer, "utc_now", lambda: made.now)
    monkeypatch.setattr(peer, "_later", lambda task, *args: task(*args))
    monkeypatch.setattr(get_settings(), "upload_dir", str(tmp_path))
    made.folder = tmp_path
    return made


def test_sunday_sessions_exist_once(world):
    first = world.get("student-a", "sessions").json()["sessions"]
    again = world.get("student-b", "sessions").json()["sessions"]
    assert [s["id"] for s in first] == [s["id"] for s in again]
    assert len(first) >= 4 and {s["track"] for s in first} == {"web", "data"}
    assert first[0]["minutes"] == 46 and first[0]["startsAt"].endswith("Z")
    assert world.get("employer-1", "sessions").status_code == 403


def test_only_a_reviewer_adds_a_session_in_the_future(world):
    body = {"track": "web", "pace": "quick", "startsAt": (world.now + timedelta(hours=1)).isoformat()}
    assert world.post("student-a", "", body).status_code == 403
    for starts in ("2027-06-01T10:00:00", (world.now - timedelta(seconds=1)).isoformat(), "9999-12-31T23:59:59Z"):
        assert world.post("reviewer-1", "", {**body, "startsAt": starts}).json()["error"]["code"] == "VALIDATION"
    assert world.post("reviewer-1", "", body).json()["minutes"] == 7
    assert world.post("reviewer-1", "", body).json()["error"]["code"] == "WRONG_STATE"


def test_joining_and_leaving(world):
    root = world.session([])
    assert world.post("student-a", root + "/join", {"consent": False, "lang": "en"}).status_code == 422
    for _ in range(2):
        joined = world.post("student-a", root + "/join", {"consent": True, "lang": "hi"}).json()
        assert (joined["booked"], joined["joined"], joined["status"]) == (1, True, "open")
    assert world.names() == []  # the bank is asked at the start
    left = world.post("student-a", root + "/leave").json()
    assert (left["booked"], left["joined"]) == (0, False)
    assert world.post("student-a", root + "/room", {"after": 0}).status_code == 403
    world.post("student-a", root + "/join", {"consent": True, "lang": "hi"})
    world.now = world.starts
    assert world.post("student-b", root + "/join", {"consent": True, "lang": "en"}).status_code == 409
    assert world.post("student-a", root + "/leave").status_code == 409


def test_a_full_session_takes_nobody_else(world, monkeypatch):
    monkeypatch.setattr(peer, "PLACES", 1)
    root = world.session(["student-a"])
    assert world.post("student-b", root + "/join", {"consent": True, "lang": "en"}).json()["error"]["code"] == "WRONG_STATE"


def test_the_room_opens_ten_minutes_before(world):
    root = world.session(["student-a"])
    world.now = world.starts - timedelta(minutes=10, seconds=1)
    assert world.post("student-a", root + "/room", {"after": 0}).status_code == 409
    world.now += timedelta(seconds=1)
    assert world.room("student-a")["status"] == "waiting"
    assert world.audio("student-a", 1, 0).status_code == 409


def test_the_live_room_shows_the_right_things(world):
    room = world.live()
    assert (room["status"], room["phaseCount"], room["segmentSeconds"], room["checkedIn"]) == ("live", 14, 20, 4)
    assert room["phase"]["kind"] == "prepare" and room["phase"]["youTeach"] is None
    assert room["me"] == {"slot": 0, "candidateCode": "C-7K2M"}
    assert room["partner"] == {"slot": 1, "candidateCode": "C-2B4N", "online": True}
    assert room["offerer"] is True and world.room("student-b")["offerer"] is False
    assert room["card"]["title"]["en"] == "Sample topic 1" and room["question"] is None
    assert world.room("student-b")["card"]["title"]["en"] == "Sample topic 2"
    assert "keyPoints" not in str(room) and "Why does this matter?" not in str(room)

    world.go(1)
    teacher, listener = world.room("student-a"), world.room("student-b")
    assert (teacher["phase"]["youTeach"], listener["phase"]["youTeach"]) == (True, False)
    assert teacher["card"] == listener["card"] and teacher["card"]["task"]["en"]
    world.go(2)
    assert world.room("student-a")["question"] == world.room("student-b")["question"] == {"en": "Why does this matter?", "hi": "यह क्यों ज़रूरी है?"}
    world.go(5)
    explain = world.room("student-a")
    assert explain["card"]["title"]["en"] == "Sample topic 2"
    assert explain["card"]["task"] == {"en": "", "hi": ""} and explain["question"] is None
    world.go(7)
    second = world.room("student-a")
    assert (second["phase"]["round"], second["partner"]["slot"], second["card"]["title"]["en"]) == (2, 2, "Sample topic 2")
    assert second["partner"]["online"] is False  # student-c has not polled since the start


def test_turn_settings_reach_the_browser(world, monkeypatch):
    world.session(["student-a"])
    assert len(world.room("student-a")["iceServers"]) == 1
    for name, value in (("turn_url", "turn:relay.test"), ("turn_username", "u"), ("turn_password", "p")):
        monkeypatch.setattr(get_settings(), name, value)
    assert world.room("student-a")["iceServers"][1] == {"urls": "turn:relay.test", "username": "u", "credential": "p"}


def test_leftover_and_absent_students_are_not_matched(world):
    assert world.live(STUDENTS[:3])["phaseCount"] == 7
    # The last to check in is left over.
    assert world.room("student-c")["status"] == "not_matched"
    assert world.get("student-c", f"sessions{world.root}/report").json() == {"status": "none", "report": None}
    # A pair also keeps and sends all four challenges.
    world.go(6, 25 + 21)
    world.now += timedelta(seconds=60)
    world.room("student-a")
    body = next(body for name, body in world.calls if name == "report")
    assert len(body["challenges"]) == 4 and [s["slot"] for s in body["students"]] == [0, 1]


def test_forming_waits_for_the_integrity_service(world):
    world.down = {"challenges"}
    assert world.live()["status"] == "waiting"
    with world.sessions() as db:
        assert db.scalar(select(func.count()).select_from(PeerGroup)) == 0
        assert db.scalar(select(PeerSession.formed_at).where(PeerSession.id == world.root[1:])) is None
    world.down = set()
    room = world.room("student-b")
    assert (room["status"], room["me"]["slot"], room["phase"]["index"]) == ("live", 1, 0)
    assert world.calls[-1][1]["ai"] is False


@pytest.mark.parametrize("prepared", [True, False])
def test_groups_form_once_with_everyone_polling_together(world, monkeypatch, prepared):
    monkeypatch.setattr(get_settings(), "peer_ai_challenges", prepared)
    world.session()
    world.now = world.starts - timedelta(seconds=1)
    for who in STUDENTS:
        world.room(who)
    world.now = world.starts
    together = Barrier(4)

    def poll(who):
        together.wait()
        return world.room(who)["status"]

    with ThreadPoolExecutor(4) as pool:
        assert "live" in list(pool.map(poll, STUDENTS))
    assert [world.room(who)["status"] for who in STUDENTS] == ["live"] * 4
    with world.sessions() as db:
        assert db.scalar(select(func.count()).select_from(PeerGroup)) == 1
        assert sorted(db.scalars(select(PeerMember.slot)).all()) == [0, 1, 2, 3]
    assert [c[1]["ai"] for c in world.calls] == [prepared]  # one request: AI after the first join, or the bank at the start
    with world.sessions() as db:
        assert len(db.scalar(select(PeerGroup.challenges))) == 4


def test_failed_ai_challenges_fall_back_to_the_bank(world, monkeypatch):
    monkeypatch.setattr(get_settings(), "peer_ai_challenges", True)
    world.down = {"challenges"}
    world.session(STUDENTS[:2])
    world.down = set()
    world.now = world.starts - timedelta(seconds=1)
    for who in STUDENTS[:2]:
        world.room(who)
    world.now = world.starts
    assert world.room("student-a")["status"] == "live"
    assert [c[1]["ai"] for c in world.calls] == [True, False]


def test_signals_reach_only_the_current_partner(world):
    world.live()
    path = world.root + "/signals"
    sent = world.post("student-a", path, {"kind": "offer", "data": "sdp"}).json()["id"]
    assert world.room("student-b")["signals"] == [{"id": sent, "kind": "offer", "data": "sdp"}]
    assert world.room("student-b", after=sent)["signals"] == []
    assert all(world.room(who)["signals"] == [] for who in ("student-a", "student-c", "student-d"))
    for bad in ({"kind": "offer", "data": "x" * 65537}, {"kind": "offer", "data": "a\x00"}, {"kind": "other", "data": ""}):
        assert world.post("student-a", path, bad).status_code == 422
    world.go(7)
    assert world.room("student-b")["signals"] == []
    world.post("student-a", path, {"kind": "hello", "data": ""})
    assert len(world.room("student-c")["signals"]) == 1
    world.go(13, 60)
    assert world.room("student-a")["status"] == "finished"
    assert world.post("student-a", path, {"kind": "hello", "data": ""}).status_code == 409


def test_an_audio_piece_is_stored_once(world):
    world.live()
    world.go(1, 20)
    assert world.audio("student-a", 1, 9999).json() == {"phase": 1, "seq": 9999}
    assert world.audio("student-a", 1, 0).json() == {"phase": 1, "seq": 0}
    assert world.audio("student-a", 1, 0, b"other").status_code == 200
    together = Barrier(6)

    def upload(n):
        together.wait()
        return world.audio("student-a", 1, 1, b"same%d" % n).status_code

    with ThreadPoolExecutor(6) as pool:
        assert list(pool.map(upload, range(6))) == [200] * 6
    files = [f for f in world.folder.rglob("*") if f.is_file()]
    assert len(files) == 3 and b"sound" in [f.read_bytes() for f in files]
    assert files[0].parent.parent.name == world.root[1:] and files[0].parent.parent.parent.name == "peer"
    assert world.names().count("transcribe") == 3
    # The listener's piece is kept but not written down.
    assert world.audio("student-b", 1, 0).status_code == 200
    assert world.names().count("transcribe") == 3


def test_audio_outside_its_phase_is_refused(world):
    world.live()
    assert world.audio("student-a", 0, 0).status_code == 409  # prepare is not recorded
    assert world.audio("student-a", 1, 0).status_code == 409  # not begun
    world.go(2, 90)
    assert world.audio("student-a", 1, 0).status_code == 200
    world.go(2, 91)
    assert world.audio("student-a", 1, 1).status_code == 409
    for phase, seq, data in ((2, 0, b""), (2, 0, b"x" * (600 * 1024 + 1)), (14, 0, b"x"), (2, -1, b"x")):
        assert world.audio("student-a", phase, seq, data).status_code == 422
    assert world.client.put("/api/peer/sessions/..%2f..%2fx/audio/2/0", headers=world.heads["student-a"], content=b"x").status_code in (404, 422)


def test_video_is_kept_for_the_reviewer_only(world):
    world.live()
    path = f"/api/peer/sessions{world.root}/video"

    def video(who, phase, seq, data=b"film"):
        return world.client.put(f"{path}/{phase}/{seq}", headers={**world.heads[who], "Content-Type": "video/webm"}, content=data)

    assert video("student-a", 0, 0).status_code == 409  # prepare is not recorded
    assert video("student-a", 1, 0).status_code == 409  # not begun
    world.go(1, 20)
    for data in (b"film", b"other"):
        assert video("student-a", 1, 200, data).json() == {"phase": 1, "seq": 200}
    together = Barrier(4)

    def upload(n):
        together.wait()
        return video("student-b", 1, 1, b"same%d" % n).status_code

    with ThreadPoolExecutor(4) as pool:
        assert list(pool.map(upload, range(4))) == [200] * 4
    assert len([f for f in world.folder.rglob("*") if f.is_file()]) == 2
    assert video("student-a", 1, 201, b"x" * (900 * 1024 + 1)).status_code == 422
    assert video("student-a", 1, 201, b"x" * 900 * 1024).status_code == 200
    assert video("student-a", 1, 202, b"").status_code == 422
    world.go(2, 600)
    assert video("student-a", 1, 202).status_code == 200
    world.go(2, 601)
    assert video("student-a", 1, 203).status_code == 409
    assert video("reviewer-1", 1, 0).status_code == 403
    assert "transcribe" not in world.names()

    student = world.get("reviewer-1", f"sessions{world.root}/reports").json()["students"][0]
    first = student["video"][0]
    assert first == {"id": first["id"], "phase": 1, "kind": "teach", "round": 1, "seq": 200}
    assert [v["seq"] for v in student["video"]] == [200, 201, 202] and student["audio"] == []
    played = world.get("reviewer-1", f"video/{first['id']}")
    assert (played.content, played.headers["content-type"]) == (b"film", "video/webm")
    for who in ("student-a", "employer-1"):
        assert world.get(who, f"video/{first['id']}").status_code == 403
    assert world.get("reviewer-1", "video/pvid_" + "0" * 32).status_code == 404
    with world.sessions() as db:
        assert db.scalar(select(PeerVideo.bytes).where(PeerVideo.id == first["id"])) == 4


def test_a_report_can_be_made_again(world):
    world.live()
    own = f"sessions{world.root}/report"

    def restart():
        with world.sessions() as db:
            return peer.restart_report(db, db.scalar(select(PeerGroup.id)))

    assert restart() is False  # the test is not over
    world.go(13, 45 + 21)
    world.room("student-a")
    before = world.get("student-a", own).json()
    assert before["status"] == "ready"
    world.down = {"report"}
    assert restart() is True
    assert world.names().count("report") == 2
    assert world.get("student-a", own).json() == before  # the new one failed
    world.down = set()
    with world.sessions() as db:
        for member in db.scalars(select(PeerMember)):
            member.report = {"old": True}
        db.commit()
    assert restart() is True
    assert world.get("student-a", own).json() == before
    with world.sessions() as db:
        group = db.scalar(select(PeerGroup))
        group.report_status = "processing"
        db.commit()
        assert peer.restart_report(db, group.id) is False
        assert peer.restart_report(db, "missing") is False


def test_the_moderator_asks_once_after_half_of_the_phase(world):
    world.live()
    world.go(1, 149)
    world.audio("student-a", 1, 0)
    assert "question" not in world.names()
    world.go(1, 155)
    world.audio("student-a", 1, 1)
    world.audio("student-a", 1, 2)
    assert world.names().count("question") == 1
    asked = next(body for name, body in world.calls if name == "question")
    assert asked["kind"] == "teach" and asked["transcript"].count("sample") == 2
    assert asked["challenge"]["public"]["title"]["en"] == "Sample topic 1"
    world.go(2)
    assert world.room("student-b")["question"]["en"] == "Can you give one more example?"


def test_a_late_question_does_not_replace_the_shown_one(world):
    world.live()
    world.go(1, 155)
    real = world.integrity

    def slow(path, payload, timeout=10):
        if path.endswith("question"):
            world.go(2)
            assert world.room("student-a")["question"]["en"] == "Why does this matter?"
        return real(path, payload, timeout)

    peer.integrity_post_sync = slow
    world.audio("student-a", 1, 4)
    assert "question" in world.names()
    assert world.room("student-b")["question"]["en"] == "Why does this matter?"


def test_the_report_is_made_once_and_stays_private(world):
    world.live()
    world.go(1, 20)
    world.down = {"transcribe"}
    world.audio("student-a", 1, 0)
    world.down = set()
    world.go(13, 45 + 20)
    own = f"sessions{world.root}/report"
    assert world.get("student-a", own).json() == {"status": "processing", "report": None}
    assert "report" not in world.names()
    world.now += timedelta(seconds=1)
    assert world.get("student-a", own).json()["status"] == "processing"  # this read starts it
    for _ in range(2):
        assert world.get("student-a", own).json()["status"] == "ready"
    assert world.names().count("report") == 1 and world.names().count("transcribe") == 2
    body = next(body for name, body in world.calls if name == "report")
    assert [s["slot"] for s in body["students"]] == [0, 1, 2, 3] and len(body["challenges"]) == 4
    assert body["students"][0]["parts"][0] == {"kind": "teach", "round": 1, "topic": 0, "question": None, "text": "This is a sample transcript."}

    everyone = world.get("reviewer-1", f"sessions{world.root}/reports").json()
    assert [(s["candidateCode"], s["group"], s["slot"], s["status"]) for s in everyone["students"]][0] == ("C-7K2M", 1, 0, "ready")
    piece = everyone["students"][0]["audio"][0]
    assert {k: piece[k] for k in ("phase", "kind", "round", "seq", "text")} == {
        "phase": 1, "kind": "teach", "round": 1, "seq": 0, "text": "This is a sample transcript."}
    assert world.get("reviewer-1", f"audio/{piece['id']}").content == b"sound"
    assert world.get("student-a", f"audio/{piece['id']}").status_code == 403
    assert world.get("student-a", f"sessions{world.root}/reports").status_code == 403
    assert world.get("reviewer-1", own).status_code == 403
    assert "Aarav" not in str(everyone) and "@example.com" not in str(everyone)


def test_a_failed_or_stuck_report_is_asked_for_again(world):
    world.live()
    world.go(13, 45 + 21)
    own = f"sessions{world.root}/report"
    world.down = {"report"}
    assert world.room("student-a")["status"] == "finished"
    assert world.get("student-a", own).json() == {"status": "failed", "report": None}
    world.now += timedelta(seconds=60)
    assert world.get("student-a", own).json()["status"] == "failed"
    assert world.names().count("report") == 1
    with world.sessions() as db:
        db.scalar(select(PeerGroup)).report_status = "processing"
        db.commit()
    world.down = set()
    world.now += timedelta(seconds=240)
    assert world.get("student-a", own).json()["status"] == "processing"
    assert world.names().count("report") == 1
    world.now += timedelta(seconds=1)
    world.get("student-a", own)
    assert world.names().count("report") == 2
    assert world.get("student-a", own).json()["status"] == "ready"


def test_a_replaced_report_run_changes_nothing(world):
    world.live()
    with world.sessions() as db:
        group = db.scalar(select(PeerGroup))
        group.report_status, group.report_at = "processing", world.now
        db.commit()
    peer._make_report(group.id, world.now - timedelta(minutes=6))
    with world.sessions() as db:
        assert db.scalar(select(PeerGroup.report_status)) == "processing"
        assert db.scalars(select(PeerMember.report)).all() == [None] * 4


def test_only_joined_students_get_in(world):
    world.live(STUDENTS[:2])
    body = {"after": 0}
    assert world.post("student-c", world.root + "/room", body).status_code == 403
    assert world.post("reviewer-1", world.root + "/room", body).status_code == 403
    assert world.audio("student-c", 0, 0).status_code == 403
    assert world.post("student-c", world.root + "/signals", {"kind": "hello", "data": ""}).status_code == 403
    assert world.get("student-c", f"sessions{world.root}/report").status_code == 403
    assert world.post("student-a", "/peer_" + "0" * 32 + "/room", body).status_code == 404
    assert world.post("student-a", "/other/room", body).status_code == 422


def test_seven_students_make_a_four_a_pair_and_one_left(world):
    root = world.session([])
    with world.sessions() as db:
        for n in range(7):
            db.add(User(id=f"peer-{n}", type="student", candidate_code=f"P-{n}"))
            db.flush()
            db.add(PeerMember(id=f"mem-{n}", session_id=root[1:], user_id=f"peer-{n}", lang="en",
                              checked_in_at=world.now + timedelta(seconds=n), last_seen_at=world.starts))
        db.commit()
    world.now = world.starts
    with world.sessions() as db:
        peer._form_groups(db, db.get(PeerSession, root[1:]))
        assert [len(g.plan) for g in db.scalars(select(PeerGroup).order_by(PeerGroup.number))] == [14, 7]
        assert [m.slot for m in db.scalars(select(PeerMember).order_by(PeerMember.id))] == [0, 1, 2, 3, 0, 1, None]
        assert db.scalar(select(func.count()).select_from(PeerAudio)) == 0


# ---- A room two friends start themselves ----


def friends(world, pace="quick"):
    made = world.client.post("/api/peer/rooms", headers=world.heads["student-a"],
                             json={"track": "web", "pace": pace, "consent": True, "lang": "en"}).json()
    world.root = "/" + made["id"]
    code = made["roomCode"]
    joined = world.client.post("/api/peer/rooms/join", headers=world.heads["student-b"],
                               json={"code": code.lower(), "consent": True, "lang": "hi"})
    assert joined.status_code == 200, joined.text
    return code


def begin(world):
    friends(world)
    assert world.room("student-a")["status"] == "waiting"  # alone, so nothing starts
    world.now += timedelta(minutes=30)
    world.room("student-a")
    assert world.room("student-b")["status"] == "waiting"
    world.now += timedelta(seconds=5)
    world.room("student-b")
    return world.room("student-a")


def test_a_room_starts_when_both_friends_are_in(world):
    live = begin(world)
    assert live["status"] == "live" and live["phase"]["kind"] == "prepare" and live["phase"]["rounds"] == 1
    assert world.room("student-b")["partner"]["slot"] == 0


def test_a_room_is_private_and_takes_two(world):
    code = friends(world)
    listed = [s["id"] for s in world.get("student-c", "sessions").json()["sessions"]]
    assert world.root[1:] not in listed
    third = world.client.post("/api/peer/rooms/join", headers=world.heads["student-c"], json={"code": code, "consent": True, "lang": "en"})
    assert third.status_code == 409
    wrong = world.client.post("/api/peer/rooms/join", headers=world.heads["student-c"], json={"code": "ZZZZZZ", "consent": True, "lang": "en"})
    assert wrong.status_code == 404


def test_friends_can_leave_and_come_back(world):
    begin(world)
    code = next(s["roomCode"] for s in world.get("student-b", "sessions").json()["sessions"] if s["id"] == world.root[1:])
    world.now += timedelta(seconds=20)
    back = world.client.post("/api/peer/rooms/join", headers=world.heads["student-b"], json={"code": code, "consent": True, "lang": "en"})
    assert back.status_code == 200 and world.room("student-b")["status"] == "live"


def test_going_on_early_needs_whose_turn_it_is(world):
    begin(world)

    def press(who, phase, **more):
        return world.post(who, world.root + "/next", {"phase": phase, **more}).json()

    assert press("student-a", 0) == {"moved": False}
    assert world.room("student-b")["phase"]["ready"] == [0]
    assert press("student-b", 0) == {"moved": True}
    assert world.room("student-a")["phase"]["kind"] == "teach"
    assert press("student-a", 0) == {"moved": False}  # a late click
    assert press("student-b", 1) == {"moved": False}  # only the one who teaches
    assert press("student-a", 1) == {"moved": True}
    assert press("student-b", 2) == {"moved": True}  # no more doubts
    phase = world.room("student-a")["phase"]
    assert (phase["index"], phase["kind"], phase["youTeach"]) == (3, "teach", False)
    assert press("student-a", 3, end=True) == {"moved": True}
    assert world.room("student-b")["status"] == "finished"
    listed = {s["id"]: s for s in world.get("student-a", "sessions").json()["sessions"]}
    assert listed[world.root[1:]]["status"] == "over"


def test_a_planned_session_cannot_be_hurried(world):
    world.live(["student-a", "student-b"])
    assert world.post("student-a", world.root + "/next", {"phase": 0}).status_code == 409


def test_the_board_log_is_kept_and_played_again(world):
    import gzip
    import json

    world.live(["student-a", "student-b"])
    world.go(1, 5)
    url = f"/api/peer/sessions{world.root}/trace/1/0"

    def put(who, data, url=url):
        return world.client.put(url, headers={**world.heads[who], "Content-Type": "application/gzip"}, content=data)

    events = [["p", 100, 0, 3.5, 2.0], ["h", 900, 1, 4, 20]]
    for _ in range(2):
        assert put("student-a", gzip.compress(json.dumps(events).encode())).status_code == 200
    assert put("student-b", gzip.compress(b'[["p", 50, 0, 1, 1]]')).status_code == 200
    for bad in (b"plain", gzip.compress(b'{"a": 1}'), gzip.compress(b'[["p", "x"]]'), gzip.compress(b"[" + b" " * 2_000_000 + b"]")):
        assert put("student-a", bad).status_code == 422
    assert put("student-a", gzip.compress(b"[]"), url.replace("/1/0", "/0/0")).status_code == 409
    assert world.get("student-a", f"sessions{world.root}/board/C-7K2M").status_code == 403
    part = world.get("reviewer-1", f"sessions{world.root}/board/C-7K2M").json()["parts"][0]
    assert [e[1:3] for e in part["events"]] == [["p", 50], ["p", 100], ["h", 900]]
    assert part["teacher"] == "C-7K2M" and part["card"]["title"]
