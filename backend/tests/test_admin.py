"""The admin panel: reviewers only, codes only, and rechecks that respect a person's decision."""
from datetime import timedelta

import pytest
from sqlalchemy import event, select

from app import admin, live_test, teach
from app.clock import utc_now
from app.integrity_client import IntegrityUnavailable
from app.models import Attempt, LiveTest, PeerGroup, Score, TeachSession, User
from app.seed import PEOPLE
from tests.test_peer import world  # noqa: F401
from tests.test_postgres_prompt2 import TEST_DATABASE_URL, postgres_client  # noqa: F401

pytestmark = pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is required")

CODE = "C-7K2M"  # student-a
STEPS = [{"id": f"s{n}", "kind": "point", "seconds": 30, "prompt": {"en": "Point.", "hi": "दिखाइए।"}} for n in range(4)]
PASTE = {"code": "PASTE", "severity": "medium", "source": "system", "reason": {"en": "Paste.", "hi": "पेस्ट।"}}


class Admin:
    def __init__(self, world):  # noqa: F811
        self.world, self.client, self.sessions = world, world.client, world.sessions
        self.reviews, self.down, self.during = 0, False, None

    def integrity(self, path, payload, timeout=10):
        self.reviews += path != "/integrity/student/analysis"  # the automatic scoring is not a review
        if self.during:
            self.during()
        if self.down:
            raise IntegrityUnavailable("down")
        return {"flags": [PASTE], "aiReviewed": True, "needsReview": True}

    def get(self, path, who="reviewer-1", **headers):
        return self.client.get(f"/api/admin/{path}", headers={**self.world.heads[who], **headers})

    def post(self, path, who="reviewer-1"):
        return self.client.post(f"/api/admin/{path}", headers=self.world.heads[who])

    def recheck(self, test_id):
        return self.post(f"live-tests/{test_id}/recheck")

    def live_test(self, number, status="clear", passed=4, minutes_ago=1, who="student-a"):
        """Finished, unless the status is None."""
        test_id = f"live_{number:032x}"
        at = utc_now() - timedelta(minutes=minutes_ago)
        with self.sessions() as db:
            db.add(LiveTest(
                id=test_id, user_id=who, lang="en", test_id="sql-1", public={"code": "x", "steps": STEPS},
                private={"answer": "hidden-answer"}, events=[{"type": "hidden-event"}], created_at=at, finished_at=at if status else None,
                steps={s["id"]: {"opens": 2, "passed": True, "seconds": 3.5} for s in STEPS[:passed]},
                review_status=status, flags=[], ai_reviewed=False,
            ))
            db.commit()
        return test_id

    def lesson(self, number, status="ready"):
        said = {"heard": "this adds every number in the list and then divides by the count"}
        with self.sessions() as db:
            db.add(TeachSession(
                id=f"teach_{number:032x}", user_id="student-a", topic_id="py-average", lang="en", status=status,
                steps={str(n): said for n in (1, 2, 3)}, created_at=utc_now(), report={"score": 85, "explained": ["the sum"], "mistakes": [], "missed": []},
                events=[{"t": 0, "type": "step", "data": {"n": 1, "phase": "teach"}}, {"t": 2000, "type": "run", "data": {"output": "4.0"}}],
            ))
            db.commit()
        return f"teach_{number:032x}"

    def attempt(self, number, status, total=None):
        with self.sessions() as db:
            db.add(Attempt(id=f"att_{number}", user_id="student-a", role_id="data-analyst", number=number, attempts_left=0, status=status,
                           lang="en", seed="hidden-seed", levels_private=["hidden-tests"], server_now=utc_now() + timedelta(minutes=number)))
            db.flush()
            if total is not None:
                db.add(Score(id=f"score_{number}", attempt_id=f"att_{number}", total=total, breakdown=[{"skill": "SQL basics", "score": 18, "max": 20}],
                             question_scores=[], feedback=[], reason={}, change_passed=True))
            db.commit()

    def status(self, test_id):
        with self.sessions() as db:
            return db.get(LiveTest, test_id).review_status

    def set(self, test_id, **values):
        with self.sessions() as db:
            for name, value in values.items():
                setattr(db.get(LiveTest, test_id), name, value)
            db.commit()


@pytest.fixture
def panel(world, monkeypatch):  # noqa: F811
    made = Admin(world)
    monkeypatch.setattr(live_test, "integrity_post_sync", made.integrity)
    monkeypatch.setattr(live_test, "SessionLocal", made.sessions)
    monkeypatch.setattr(admin, "SessionLocal", made.sessions)
    return made


def peer_session(panel):
    """Four students, one voice piece and one video piece of student-a, and a finished report."""
    world = panel.world  # noqa: F811
    world.live()
    world.go(1, 5)
    assert world.audio("student-a", 1, 0).status_code == 200
    film = world.client.put(f"/api/peer/sessions{world.root}/video/1/0", headers={**world.heads["student-a"], "Content-Type": "video/webm"}, content=b"film")
    assert film.status_code == 200
    world.go(-1, 200)
    return world.root[1:]


def test_only_a_reviewer_may_look_or_recheck(panel):
    test_id = panel.live_test(1)
    lesson_id = panel.lesson(1)
    for who, expected in (("student-a", 403), ("employer-1", 403)):
        for path in ("students", f"students/{CODE}", f"live-tests/{test_id}/recording", f"live-tests/{test_id}/replay", f"lessons/{lesson_id}/recording"):
            assert panel.get(path, who).status_code == expected
        for path in (f"live-tests/{test_id}/recheck", f"peer-sessions/peer_{'0' * 32}/students/{CODE}/recheck"):
            assert panel.post(path, who).status_code == expected
    assert panel.client.get("/api/admin/students").status_code == 401
    assert panel.status(test_id) == "clear" and panel.reviews == 0


def test_the_list_counts_each_kind_of_work(panel):
    panel.attempt(1, "failed", 40)
    panel.attempt(2, "passed", 74)
    panel.attempt(3, "under_review", 80)
    panel.live_test(1, "clear")
    panel.live_test(2, "cleared")
    panel.live_test(3, "confirmed")
    panel.live_test(4, "requested")
    panel.live_test(5, "clear", passed=2)
    panel.live_test(6, None)
    panel.lesson(1)
    panel.lesson(2, "open")
    panel.world.session(["student-a", "student-b"])
    reply = panel.get("students")
    assert reply.headers["cache-control"] == "no-store"
    rows = {row["candidateCode"]: row for row in reply.json()["students"]}
    assert set(rows) == {person[1] for person in PEOPLE}
    last = rows[CODE].pop("lastActiveAt")
    assert last.endswith("Z")
    assert rows[CODE] == {"candidateCode": CODE, "attempts": 3, "liveTests": 6, "lessons": 2, "peerSessions": 1, "passed": 3, "needsReview": 2, "analysed": False, "score": None}
    assert rows["C-2B4N"]["peerSessions"] == 1
    assert rows["C-8M9P"] == {"candidateCode": "C-8M9P", "attempts": 0, "liveTests": 0, "lessons": 0, "peerSessions": 0, "passed": 0, "needsReview": 0, "lastActiveAt": None, "analysed": False, "score": None}


def test_the_list_asks_the_database_the_same_number_of_times_for_any_number_of_students(panel):
    asked = []
    engine = panel.sessions.kw["bind"]
    event.listen(engine, "before_cursor_execute", lambda *args: asked.append(args[2]))
    panel.get("students")
    few = len(asked)
    with panel.sessions() as db:
        db.add_all(User(id=f"many-{n}", type="student", candidate_code=f"M-{n:04d}") for n in range(30))
        db.commit()
    for n in range(30):
        panel.live_test(n, who=f"many-{n}")
    asked.clear()
    assert len(panel.get("students").json()["students"]) == 34
    assert len(asked) == few


def test_one_student_shows_every_test(panel):
    panel.attempt(1, "in_progress")
    panel.attempt(2, "passed", 74)
    test_id = panel.live_test(1, "clear", passed=3)
    panel.set(test_id, review_note="Looked fine.")
    session_id = peer_session(panel)
    reply = panel.get(f"students/{CODE}")
    assert reply.headers["cache-control"] == "no-store"
    student = reply.json()
    assert [(a["number"], a["status"], a["total"], len(a["breakdown"])) for a in student["attempts"]] == [(2, "passed", 74, 1), (1, "in_progress", None, 0)]
    assert set(student["attempts"][0]) == {"id", "roleId", "number", "status", "startedAt", "total", "breakdown"}
    test = student["liveTests"][0]
    assert set(test) == {"id", "testId", "createdAt", "finishedAt", "done", "of", "passed", "reviewStatus", "aiReviewed", "flags", "reviewNote", "results", "hasRecording", "hasMouse", "score"}
    assert (test["done"], test["of"], test["passed"], test["reviewNote"], test["hasRecording"]) == (3, 4, True, "Looked fine.", False)
    assert test["results"][0] == {"id": "s0", "prompt": STEPS[0]["prompt"], "passed": True, "seconds": 3.5, "repeats": 1}
    assert test["results"][3]["passed"] is False
    taught = student["peer"][0]
    assert set(taught) == {"sessionId", "track", "startsAt", "pace", "status", "report", "audio", "video", "score"}
    assert (taught["sessionId"], taught["track"], [a["phase"] for a in taught["audio"]], [v["phase"] for v in taught["video"]]) == (session_id, "web", [1], [1])
    others = panel.get("students/C-2B4N").json()["peer"][0]
    assert others["audio"] == others["video"] == []
    assert panel.get("students/C-NONE").status_code == 404


def test_no_identity_and_no_hidden_data_leaves(panel):
    panel.attempt(1, "passed", 74)
    test_id = panel.live_test(1, "clear")
    session_id = peer_session(panel)
    panel.lesson(1)
    panel.get(f"students/{CODE}")  # makes the report
    replies = [panel.get("students"), panel.get(f"live-tests/{test_id}/replay"), panel.get(f"students/{CODE}"), panel.recheck(test_id),
               panel.post(f"peer-sessions/{session_id}/students/{CODE}/recheck")]
    with panel.sessions() as db:
        challenge = db.scalar(select(PeerGroup.challenges))[0]["private"]
    secrets = ["hidden", "private", "keyPoints", "student-a", challenge["question"]["en"]]
    for person in PEOPLE:
        secrets += [person[2], person[3], person[4], person[5]]
    for reply in replies:
        assert reply.status_code == 200
        assert [word for word in secrets if word in reply.text] == []


def test_the_recording_plays_whatever_the_review_says_and_can_be_searched(panel):
    test_id = panel.live_test(1, "confirmed")
    path = f"live-tests/{test_id}/recording"
    assert panel.get(path).status_code == 404
    file = live_test.recording_path(test_id)
    file.parent.mkdir(parents=True)
    file.write_bytes(b"0123456789")
    whole = panel.get(path)
    assert (whole.content, whole.headers["content-type"], whole.headers["cache-control"]) == (b"0123456789", "video/webm", "no-store")
    part = panel.get(path, Range="bytes=2-4")
    assert (part.status_code, part.content, part.headers["content-range"]) == (206, b"234", "bytes 2-4/10")
    assert panel.get(f"students/{CODE}").json()["liveTests"][0]["hasRecording"] is True
    assert panel.get("live-tests/live_x/recording").status_code == 422


def test_a_lesson_shows_what_the_student_did_and_its_recording(panel):
    lesson_id = panel.lesson(1)
    path = f"lessons/{lesson_id}/recording"
    assert panel.get(path).status_code == 404
    file = teach.recording_file(lesson_id)
    file.parent.mkdir(parents=True)
    file.write_bytes(b"film")
    lesson = panel.get(f"students/{CODE}").json()["lessons"][0]
    assert (lesson["title"], lesson["status"], lesson["taught"], lesson["report"]["score"], lesson["hasRecording"]) == ("Average of a list", "ready", True, 85, True)
    assert lesson["steps"][0]["heard"].startswith("this adds") and lesson["steps"][0]["actions"] == "2s ran the code, output: 4.0"
    assert lesson["steps"][1]["actions"] == lesson["steps"][0]["answerActions"] == ""
    film = panel.get(path)
    assert (film.content, film.headers["content-type"], film.headers["cache-control"]) == (b"film", "video/webm", "no-store")
    assert panel.get("students/C-2B4N").json()["lessons"] == []
    assert panel.get("lessons/teach_x/recording").status_code == 422


def test_a_recheck_replaces_the_result_but_not_the_score(panel):
    test_id = panel.live_test(1, "clear")
    reply = panel.recheck(test_id)
    assert reply.json() == {"id": test_id, "status": "processing"}
    test = panel.get(f"students/{CODE}").json()["liveTests"][0]
    assert (test["reviewStatus"], test["aiReviewed"], test["flags"], test["done"]) == ("clear", True, [PASTE], 4)
    panel.down = True
    assert panel.recheck(test_id).status_code == 200
    assert panel.status(test_id) == "clear"
    after = panel.get(f"students/{CODE}").json()["liveTests"][0]
    assert (after["flags"], after["aiReviewed"]) == ([PASTE], True)  # the earlier findings stay
    cleared = panel.live_test(2, "clear")
    assert panel.recheck(cleared).status_code == 200
    assert panel.status(cleared) == "clear"  # a check that could not run does not hold a student back


def test_a_recheck_is_refused_when_a_person_decided_or_it_is_running(panel):
    for number, (status, minutes) in enumerate([("cleared", 60), ("confirmed", 60), ("processing", 9), (None, 60)]):
        test_id = panel.live_test(number, status, minutes_ago=minutes)
        refused = panel.recheck(test_id)
        assert (refused.status_code, refused.json()["error"]["code"]) == (409, "WRONG_STATE")
        assert panel.status(test_id) == status
    assert panel.reviews == 0
    assert panel.recheck(panel.live_test(9, "processing", minutes_ago=11)).status_code == 200
    assert panel.recheck("live_" + "f" * 32).status_code == 404


def test_a_second_recheck_waits(panel):
    test_id = panel.live_test(1, "clear", minutes_ago=60)

    def meanwhile():
        assert panel.recheck(test_id).status_code == 409

    panel.during = meanwhile
    assert panel.recheck(test_id).status_code == 200
    assert (panel.status(test_id), panel.reviews, admin._checking) == ("clear", 1, set())


def test_a_peer_report_is_made_again_only_when_it_is_finished(panel):
    session_id = peer_session(panel)
    path = f"peer-sessions/{session_id}/students/{CODE}/recheck"
    panel.get(f"students/{CODE}")
    before = panel.get(f"students/{CODE}").json()["peer"][0]
    assert before["status"] == "ready" and before["report"]
    assert panel.post(path).json() == {"status": "processing"}
    assert panel.world.names().count("report") == 2
    panel.world.down = {"report"}
    assert panel.post(path).status_code == 200
    assert panel.get(f"students/{CODE}").json()["peer"][0]["report"] == before["report"]
    with panel.sessions() as db:
        db.scalar(select(PeerGroup)).report_status = "processing"
        db.commit()
    assert panel.post(path).json()["error"]["code"] == "WRONG_STATE"
    assert panel.post(f"peer-sessions/{session_id}/students/C-NONE/recheck").status_code == 404
    assert panel.post(f"peer-sessions/peer_{'0' * 32}/students/{CODE}/recheck").status_code == 404


def test_a_peer_recheck_needs_a_group(panel):
    root = panel.world.session(["student-a"])
    assert panel.get(f"students/{CODE}").json()["peer"][0]["status"] == "none"
    assert panel.post(f"peer-sessions{root}/students/{CODE}/recheck").json()["error"]["code"] == "WRONG_STATE"


def test_analysis_scores_the_best_try_of_each_test(world, monkeypatch):  # noqa: F811
    made, sent = Admin(world), []

    def integrity(path, payload, timeout=10):
        sent.append(payload)
        return {"summary": "Good with SQL.", "strengths": ["Joins"], "toPractise": [], "aiReviewed": True}

    monkeypatch.setattr(admin, "integrity_post_sync", integrity)
    assert made.post(f"students/{CODE}/analysis").status_code == 409  # nothing to analyse
    made.live_test(1, passed=2)
    made.live_test(2, passed=3)
    made.live_test(3, passed=4, status="confirmed")  # a reviewer said it does not count
    reply = made.post(f"students/{CODE}/analysis").json()
    assert reply["score"] == 75 and reply["summary"] == "Good with SQL."
    assert CODE not in str(sent) and "flag" not in str(sent).lower()
    listed = {s["candidateCode"]: s for s in made.get("students").json()["students"]}
    assert listed[CODE]["score"] == 75 and made.get(f"students/{CODE}").json()["analysis"]["score"] == 75
    assert made.post(f"students/{CODE}/analysis", who="student-a").status_code == 403


def test_the_replay_gives_clean_events_only(panel):
    test_id = panel.live_test(1, None)  # not finished, no recording
    good = [
        {"seq": 0, "t": 0, "type": "camera_off"},
        {"seq": 1, "t": 100, "type": "step_spoken", "step": "s0"},
        {"seq": 2, "t": 300, "type": "pointer", "x": 0.5, "y": 0.25, "line": 1.5, "col": 4},
        {"seq": 3, "t": 350, "type": "select", "step": "s0", "target": "2:4", "line": 1.5, "col": 4},
        {"seq": 4, "t": 400, "type": "pick", "step": "s0", "target": "2:4", "passed": "yes", "auto": True},
        {"seq": 6, "t": 900, "type": "typed", "step": "s1", "code": "y" * 9000},
        {"seq": 5, "t": 600, "type": "tab_hidden", "seconds": 5, "extra": {"any": "thing"}},
    ]
    bad = [
        "text", None, {"t": 1}, {"type": ["pick"], "t": 1}, {"type": "hidden-event", "t": 1}, {"type": "pointer", "t": 1, "x": "0.5", "y": 0.5},
        {"type": "pointer", "t": 1, "x": 7, "y": 0.5}, {"type": "pointer", "t": -1, "x": 0, "y": 0}, {"type": "pointer", "t": True, "x": 0, "y": 0},
        {"type": "typed", "t": 1, "step": "s0"}, {"type": "pick", "t": 1, "step": "other", "target": "1"}, {"type": "select", "t": 1, "step": ["s0"], "target": "1"},
    ]
    panel.set(test_id, events=bad + good)
    reply = panel.get(f"live-tests/{test_id}/replay")
    assert reply.headers["cache-control"] == "no-store"
    body = reply.json()
    assert (body["code"], body["steps"][0]) == ("x", {"id": "s0", "kind": "point", "prompt": STEPS[0]["prompt"]})
    assert [e["type"] for e in body["events"]] == ["camera_off", "step_spoken", "pointer", "select", "pick", "tab_hidden", "typed"]
    assert body["events"][3] == {"t": 350, "type": "select", "step": "s0", "target": "2:4", "line": 1.5, "col": 4}
    assert body["events"][4] == {"t": 400, "type": "pick", "step": "s0", "target": "2:4", "passed": False, "auto": True}
    assert body["events"][5] == {"t": 600, "type": "tab_hidden", "seconds": 5}
    assert len(body["events"][6]["code"]) == 5000
    assert panel.get(f"students/{CODE}").json()["liveTests"][0]["hasMouse"] is True
    assert panel.get("live-tests/live_" + "f" * 32 + "/replay").status_code == 404
