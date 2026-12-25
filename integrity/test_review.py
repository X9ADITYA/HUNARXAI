import livetest
import review


def test_one_tab_switch_or_no_camera_is_not_enough():
    events = [{"type": "camera_off"}, {"type": "tab_hidden", "seconds": 4}, {"type": "check_skipped"}]
    assert review.review(events)["needsReview"] is False


def test_paste_and_second_face_go_to_a_person():
    reply = review.review([{"type": "paste_blocked"}, {"type": "multiple_faces", "seconds": 5}])
    assert reply["needsReview"] and reply["aiReviewed"] is False
    assert {flag["code"] for flag in reply["flags"]} == {"PASTE", "MULTIPLE_FACES"}


def test_ai_reply_is_filtered(monkeypatch):
    monkeypatch.setattr(review, "_ask", lambda parts, models, timeout: {"flags": [
        {"code": "OTHER_PERSON", "severity": "strong", "detail": "A second person speaks."},
        {"code": "REJECT_THEM", "severity": "strong"},
    ]})
    reply = review.review([], "AAAA")
    assert [flag["code"] for flag in reply["flags"]] == ["OTHER_PERSON"]


def test_suggestions_work_without_ai(monkeypatch):
    monkeypatch.setattr(review, "_ask", lambda parts, models, timeout: {})
    reply = review.suggest("Junior Data Analyst", "Make sales reports", livetest.catalog())
    assert reply["source"] == "keywords" and "sql-1" in reply["tests"]
