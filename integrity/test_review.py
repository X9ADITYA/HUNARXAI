import httpx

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
    monkeypatch.delenv("RUNWARE_API_KEY", raising=False)
    monkeypatch.setattr(review, "_ask", lambda parts, models, timeout: {})
    reply = review.suggest("Junior Data Analyst", "Make sales reports", livetest.catalog())
    assert reply["source"] == "keywords" and "sql-1" in reply["tests"]


def test_sarvam_answers_first_and_gemini_is_the_backup(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "s")
    monkeypatch.setenv("GEMINI_API_KEY", "g")
    asked = []

    def post(url, **kwargs):
        asked.append(url)
        request = httpx.Request("POST", url)
        if "sarvam" in url:
            return httpx.Response(status, json={"choices": [{"message": {"content": '{"from": "sarvam"}'}}]}, request=request)
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": '{"from": "gemini"}'}]}}]}, request=request)

    monkeypatch.setattr(httpx, "post", post)
    for status, source, calls in ((200, "sarvam", 1), (402, "gemini", 2)):
        asked.clear()
        assert review._ask([{"text": "x"}], (review.SARVAM_CHAT, *review.QUICK), 5) == {"from": source}
        assert len(asked) == calls


def test_runware_answers_when_gemini_does_not(monkeypatch):
    sent = {}

    def post(url, **options):
        sent.update(options["json"], url=url)
        text = 'Sure:\n```json\n{"tests": ["sql-1", "made-up"], "why": "SQL work."}\n```'
        return httpx.Response(200, json={"choices": [{"message": {"content": text}}]},
                              request=httpx.Request("POST", url))

    monkeypatch.setattr(review, "_ask", lambda parts, models, timeout: {})
    monkeypatch.setattr(review.httpx, "post", post)
    monkeypatch.setenv("RUNWARE_API_KEY", "made-up-key")
    reply = review.suggest("Junior Data Analyst", "Make sales reports", livetest.catalog())
    assert reply == {"tests": ["sql-1"], "why": "SQL work.", "source": "ai"}
    assert sent["url"] == review.RUNWARE_URL and sent["model"] == review.RUNWARE_MODEL


def test_a_failing_runware_still_leaves_keywords(monkeypatch):
    def post(url, **options):
        return httpx.Response(402, request=httpx.Request("POST", url))

    monkeypatch.setattr(review, "_ask", lambda parts, models, timeout: {})
    monkeypatch.setattr(review.httpx, "post", post)
    monkeypatch.setenv("RUNWARE_API_KEY", "made-up-key")
    assert review.suggest("Junior Data Analyst", "Reports", livetest.catalog())["source"] == "keywords"
