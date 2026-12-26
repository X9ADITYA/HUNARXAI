import httpx
import pytest
from fastapi.testclient import TestClient

import judge0
import runner
from main import app
from practice import PRACTICE

Q = PRACTICE["practice-lesson-3"]
GOOD = "SELECT city, SUM(amount) FROM sales GROUP BY city"


def sql(code):
    return runner.run_tests(Q, code, "sample")


@pytest.mark.parametrize("code", [GOOD, GOOD + " ORDER BY city DESC", "-- note\nWITH s AS (SELECT * FROM sales) SELECT city, SUM(amount) * 1.0 FROM s GROUP BY city"])
def test_correct_sql_passes(code):
    assert sql(code)["tests"][0]["passed"]


@pytest.mark.parametrize("code", ["SELECT city, COUNT(*) FROM sales GROUP BY city", "SELEC city", "DROP TABLE sales", "SELECT 1; DROP TABLE sales", "WITH x AS (SELECT 1) DELETE FROM sales", ".shell dir", "SELECT load_extension('x')", "PRAGMA table_info(sales)", "SELECT 'Sample 1 passed'"])
def test_bad_sql_fails(code):
    result = sql(code)
    assert not result["tests"][0]["passed"]


def test_huge_result_is_refused():
    result = sql("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 100000) SELECT i FROM n")
    assert result["status"] == "error"


def test_infinite_loop_times_out():
    result = runner.run_tests({**Q, "type": "python"}, "def solve(data):\n    while True: pass", "sample")
    assert result["status"] == "timeout"


def test_printing_cannot_fake_a_result():
    question = {**Q, "type": "python", "tests": [{**Q["tests"][0], "expected": 5}]}
    fake = "import sys\ndef solve(data):\n    print(5)\n    sys.__stdout__.write('abc:[{\"value\": 5}]')\n    sys.exit(0)"
    assert not runner.run_tests(question, fake, "sample")["tests"][0]["passed"]
    assert runner.run_tests(question, "def solve(data):\n    print('hi')\n    return 5.0", "sample")["tests"][0]["passed"]


def test_runner_down_is_503_and_not_wrong(monkeypatch):
    def refuse(request):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(judge0, "_runner", judge0.Judge0("http://judge0.test", "t", httpx.MockTransport(refuse)))
    monkeypatch.setenv("SERVICE_KEY", "k")
    body = {"practiceId": "practice-lesson-1", "code": "SELECT 1"}
    client = TestClient(app)
    assert client.post("/integrity/practice-run", json=body, headers={"X-Service-Key": "k"}).status_code == 503
    assert client.post("/integrity/practice-run", json=body).status_code == 401
