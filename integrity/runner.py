"""Runs a student's answer on a question's datasets and compares the results.

Expected answers never enter the sandbox: it only returns what the code
produced, and the comparison happens here.
"""
import json
import secrets

import config
import judge0

# Both wrappers must work on Python 3.8, which many Judge0 installs have.
SQL_WRAPPER = r'''
import json, sqlite3, sys
p = json.loads(sys.stdin.read())
ALLOWED = {20, 21, 31, 33}  # read, select, function, recursive
def q(name):
    return '"' + name.replace('"', '""') + '"'
out = []
for data in p["datasets"]:
    db = sqlite3.connect(":memory:")
    for t in data["tables"]:
        db.execute("CREATE TABLE %s (%s)" % (q(t["name"]), ",".join(map(q, t["columns"]))))
        marks = ",".join("?" * len(t["columns"]))
        db.executemany("INSERT INTO %s VALUES (%s)" % (q(t["name"]), marks), t["rows"])
    db.commit()
    db.set_authorizer(lambda action, *a: sqlite3.SQLITE_OK if action in ALLOWED else sqlite3.SQLITE_DENY)
    try:
        cur = db.execute(p["code"])
        columns = [c[0] for c in cur.description or []]
        rows = [list(r) for r in cur.fetchmany(p["maxRows"] + 1)]
        if len(rows) > p["maxRows"]:
            out.append({"error": "Too many rows in the result"})
        else:
            out.append({"value": rows, "columns": columns})
    except Exception as e:
        out.append({"error": str(e)[:500]})
    db.close()
print("\n" + p["marker"] + json.dumps(out, default=str))
'''

PYTHON_WRAPPER = r'''
import contextlib, io, json, sys
p = json.loads(sys.stdin.read())
out = []
for data in p["datasets"]:
    printed = io.StringIO()
    tables = {t["name"]: [dict(zip(t["columns"], r)) for r in t["rows"]] for t in data["tables"]}
    try:
        with contextlib.redirect_stdout(printed):
            scope = {}
            exec(compile(p["code"], "answer", "exec"), scope)
            value = scope["solve"](tables)
        item = {"value": json.loads(json.dumps(value))}
    except BaseException as e:
        item = {"error": ("%s: %s" % (type(e).__name__, e))[:500]}
    item["printed"] = printed.getvalue()[:2000]
    out.append(item)
print("\n" + p["marker"] + json.dumps(out))
'''


def sql_problem(code: str):
    """Friendly message for code we will not run. The authorizer is the real guard."""
    text = code.strip()
    while text.startswith(("--", "/*")):
        end = "\n" if text.startswith("--") else "*/"
        if end not in text:
            return "Write a SELECT query."
        text = text.split(end, 1)[1].strip()
    words = text.split(None, 1)
    if not words or words[0].upper() not in ("SELECT", "WITH"):
        return "Only one SELECT or WITH query is allowed."
    return None


def execute(kind: str, code: str, datasets: list):
    """Return (status, message, one item per dataset)."""
    if len(code) > config.MAX_CODE_CHARS:
        return "error", "The code is too long.", []
    if kind == "sql" and sql_problem(code):
        return "error", sql_problem(code), []
    marker = secrets.token_hex(16) + ":"
    payload = {"code": code, "datasets": datasets, "marker": marker, "maxRows": config.MAX_RESULT_ROWS}
    wrapper = SQL_WRAPPER if kind == "sql" else PYTHON_WRAPPER
    done = judge0.get_runner().execute(wrapper, json.dumps(payload))
    if done.status == "timeout":
        return "timeout", "Your code took too long.", []
    if marker not in done.stdout:
        return "error", done.stderr[-500:] or "The code produced too much output or crashed.", []
    items = json.loads(done.stdout.rsplit(marker, 1)[1].splitlines()[0])
    if len(items) != len(datasets):
        return "error", "The code did not finish.", []
    return "ok", "", items


def same_value(a, b) -> bool:
    if isinstance(a, bool) or isinstance(b, bool):
        return a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return abs(a - b) <= max(0.01, 1e-9 * abs(b))
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(map(same_value, a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(same_value(a[k], b[k]) for k in a)
    return a == b


def matches(got, expected, kind: str, ordered: bool) -> bool:
    if kind != "sql" or ordered:
        return same_value(got, expected)
    if not isinstance(got, list) or len(got) != len(expected):
        return False
    left = list(got)
    for row in expected:
        for index, other in enumerate(left):
            if same_value(other, row):
                del left[index]
                break
        else:
            return False
    return True


def _show(value) -> str:
    if isinstance(value, list) and all(isinstance(row, list) for row in value):
        return "\n".join("|".join("NULL" if v is None else str(v) for v in row) for row in value)
    return json.dumps(value, ensure_ascii=False)


def run_tests(question: dict, code: str, mode: str):
    """mode "sample" returns a public RunResult.

    mode "hidden" returns one bool per hidden test and must never be sent to
    the browser.
    """
    tests = [t for t in question["tests"] if t["sample"] == (mode == "sample")]
    kind = question["type"]
    status, message, items = execute(kind, code, [t["data"] for t in tests])
    passed = [
        "value" in item and matches(item["value"], test["expected"], kind, question.get("ordered", False))
        for test, item in zip(tests, items)
    ] or [False] * len(tests)
    if mode == "hidden":
        return passed
    stdout, stderr = "", message
    if items:
        first = items[0]
        if "error" in first:
            status, stderr = "error", first["error"]
        else:
            stdout = _show(first["value"])
        stdout = first.get("printed", "") + stdout
    return {
        "status": status,
        "stdout": stdout[:4000],
        "stderr": stderr[:2000],
        "tests": [{"name": t["name"], "passed": ok} for t, ok in zip(tests, passed)],
    }


def run_hidden(question: dict, code: str):
    """(passed, values) for each hidden test. values is None where the code failed."""
    tests = [t for t in question["tests"] if not t["sample"]]
    if not code.strip():
        return [False] * len(tests), [None] * len(tests)
    _, _, items = execute(question["type"], code, [t["data"] for t in tests])
    values = [item.get("value") for item in items] or [None] * len(tests)
    passed = [
        v is not None and matches(v, t["expected"], question["type"], question.get("ordered", False))
        for t, v in zip(tests, values)
    ]
    return passed, values
