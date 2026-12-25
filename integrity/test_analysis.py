import analysis
import review

TESTS = [{"name": "sql-1", "score": 100, "steps": []}, {"name": "python-1", "score": 50, "steps": []}]
GOOD = {"summary": "This student reads SQL well, from one test.", "strengths": ["Joins: found in 4 s"], "toPractise": ["Loops in Python"]}


def test_the_ai_writes_the_words(monkeypatch):
    monkeypatch.setattr(review, "_ask", lambda *a, **k: GOOD)
    assert analysis.analyse(TESTS, []) == {**GOOD, "aiReviewed": True}


def test_without_ai_the_numbers_speak(monkeypatch):
    for reply in ({}, {**GOOD, "summary": 5}, {**GOOD, "strengths": "x"}):
        monkeypatch.setattr(review, "_ask", lambda *a, reply=reply, **k: reply)
        found = analysis.analyse(TESTS, [{"subjects": "web", "score": 80}])
        assert found["aiReviewed"] is False and found["strengths"][0] == "sql-1: 100%" and found["toPractise"] == ["python-1: 50%"]
