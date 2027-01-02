"""Three questions about the student's own work, then one small change.

Wording comes from templates filled with real lines and values, so it works
with no AI and always answers in time. Hindi text needs review.
"""
import judge0
import runner
import tasks
from tasks import t

SECONDS = 75
KEYWORDS = ("distinct", "where", "trim", "case", "group by", "replace", "split", "strip", "seen", "continue", "if ")


def _code_line(code: str):
    """A short, telling piece of the student's own code."""
    lines = [line.strip() for line in code.replace(" WHERE ", "\nWHERE ").replace(" where ", "\nwhere ").splitlines()]
    lines = [line for line in lines if line and not line.startswith(("#", "--", "def "))]
    for word in KEYWORDS:
        for line in lines:
            if word in line.lower():
                return " ".join(line.split()[:8])[:80]
    return " ".join(lines[-1].split()[:8])[:80] if lines else None


def _runs(spec: dict, code: str) -> bool:
    if not code.strip():
        return False
    try:
        return runner.run_tests(spec, code, "sample")["status"] == "ok"
    except judge0.RunnerBusy:
        return True  # our outage must not give the student easier or different work


def _row(spec: dict, story: str):
    """One ordinary level 2 row: normal unit, counted status, sensible value."""
    s = tasks.LEVEL2[story]
    item = spec["tests"][0]["data"]["tables"][0]
    for values in item["rows"]:
        row = dict(zip(item["columns"], values))
        if row["unit"] == s["unit"][0] and row["status"] == s["good"] and s["low"] <= row[s["value"]] <= s["high"]:
            break
    return s["id"], row[s["id"]], s["value"], row[s["value"]], row


def _questions(specs, params, answers):
    """Return [(text, expected points)] for level 2 (q4) and level 3 (q5)."""
    out = []
    code2, code3 = answers.get("q4", ""), answers.get("q5", "")
    line = _code_line(code3) or _code_line(code2)
    group = params["q4"]["groups"][0]
    if line:
        out.append((
            t("Your code has “%s”. Why did you write this part?" % line, "आपके code में “%s” है। आपने यह हिस्सा क्यों लिखा?" % line),
            ["what this line does", "which rows or values it affects"],
        ))
    else:
        names = ", ".join(specs["q4"]["tests"][0]["data"]["tables"][0]["columns"][:3])
        out.append((
            t("The table has %s. What does one row mean?" % names, "तालिका में %s हैं। एक पंक्ति का क्या अर्थ है?" % names),
            ["one row is one record", "what the columns hold"],
        ))

    story2 = params["q4"]["story"]
    key, key_value, column, value, row = _row(specs["q4"], story2)
    out.append((
        t("If %s %s had %s %s instead of %s, what changes in your result?" % (key, key_value, column, value * 2, value),
          "अगर %s %s में %s %s की जगह %s हो, तो आपके परिणाम में क्या बदलेगा?" % (key, key_value, column, value, value * 2)),
        ["the total of group %s changes" % str(row[tasks.LEVEL2[story2]["group"]]).strip().title(),
         "it rises by %s" % value],
    ))

    trap = params["q4"]["traps"][0]
    rule = tasks.rule2(trap, tasks.LEVEL2[story2])["en"]
    passed = bool(code2.strip()) and all(runner.run_hidden(specs["q4"], code2)[0])
    if passed:
        out.append((
            t("How would you check the total for %s by hand?" % group, "%s का कुल आप हाथ से कैसे जाँचेंगे?" % group),
            ["pick the rows of %s" % group, "apply the rules, then add them", rule],
        ))
    else:
        column2 = tasks.LEVEL2[story2]["group"]
        out.append((
            t("Which rows of %s would you leave out or correct before adding %s?" % (specs["q4"]["tests"][0]["data"]["tables"][0]["name"], group),
              "%s को जोड़ने से पहले %s की कौन सी पंक्तियाँ हटाएँगे या सुधारेंगे?" % (group, specs["q4"]["tests"][0]["data"]["tables"][0]["name"])),
            [rule, "rows grouped by %s" % column2],
        ))
    return out


def _change_spec(spec: dict, params: dict):
    """New hidden tests for a small change, plus the sentence asking for it."""
    story = params["story"]
    if spec["type"] == "python":
        solve = tasks.LEVEL3[story]["solve"]

        def expected(data, limit):
            return solve(tasks.records_input(data), minimum=limit)

        candidates = sorted({v for test in spec["tests"] for v in test["expected"].values()})
    else:
        def expected(data, limit):
            return tasks.run_sql(data, tasks.query2(params, change={"limit": limit}))

        candidates = sorted({int(row[1]) for test in spec["tests"] for row in test["expected"]})

    # Only datasets where the change matters may count, or the old code would
    # earn marks. Pick the limit that affects the most of them.
    strict = 1 if spec["type"] == "sql" else 0  # SQL asks for "more than"

    def affected(limit):
        # An empty expected result would reward code that returns nothing.
        return [x for x in spec["tests"][1:]
                if expected(x["data"], limit) and not runner.matches(x["expected"], expected(x["data"], limit), spec["type"], spec["type"] == "sql")]

    def useful(limit):
        keeps = sum(1 for x in spec["tests"] if expected(x["data"], limit))
        return len(affected(limit)), keeps

    limit = max((v - strict for v in candidates), key=useful)
    tests = [{**x, "expected": expected(x["data"], limit)} for x in [spec["tests"][0]] + affected(limit)]

    if spec["type"] == "python":
        reference = tasks.reference_source(story) + "\nsolve = lambda data: %s(data, minimum=%r)\n" % (tasks.LEVEL3[story]["solve"].__name__, limit)
        text = tasks.LEVEL3[story]["change"]
        instruction = t(text["en"].format(limit=limit), text["hi"].format(limit=limit))
        ordered = False
    else:
        reference = tasks.query2(params, change={"limit": limit})
        instruction = t("Now show only totals above %d, highest first." % limit, "अब केवल %d से अधिक कुल दिखाएँ, सबसे बड़ा पहले।" % limit)
        ordered = True
    change = {"type": spec["type"], "ordered": ordered, "points": 20, "tests": tests, "reference": reference}
    return change, instruction


def prepare(levels: list, answers: dict) -> dict:
    specs, params = {}, {}
    for level in levels:
        for qid, spec in level["private"]["questions"].items():
            specs[qid] = spec
            params[qid] = level["private"]["params"]

    if _runs(specs["q5"], answers.get("q5", "")):
        qid, starting = "q5", answers["q5"]
    elif _runs(specs["q4"], answers.get("q4", "")):
        qid, starting = "q4", answers["q4"]
    else:
        qid, starting = "q4", specs["q4"]["reference"]
    change, instruction = _change_spec(specs[qid], params[qid])

    questions, points = [], {}
    for index, (text, expected) in enumerate(_questions(specs, params, answers), 1):
        questions.append({"id": "v%d" % index, "text": text, "seconds": SECONDS, "answered": False})
        points["v%d" % index] = {"question": text["en"], "expected": expected}
    return {
        "questions": questions,
        "change": {"questionId": qid, "instruction": instruction, "startingCode": starting, "type": change["type"]},
        "private": {"change": change, "points": points},
    }
