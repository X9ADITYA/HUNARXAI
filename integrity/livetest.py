"""The live code tests: which actions are asked for, and whether each one was done.

`public` goes to the browser. `private` stays on the server and holds the answers.
Student Python is only parsed, never run. Student SQL runs in a throwaway
in-memory database that allows reading only.
"""
import ast
import random
import re
import sqlite3

import oral

PASS_MARK = 3  # of the four actions

SKILLS = {"python": "Python", "sql": "SQL", "javascript": "JavaScript", "datastructures": "Data structures"}
SKILLS_HI = {"python": "पाइथन", "sql": "SQL", "javascript": "जावास्क्रिप्ट", "datastructures": "डेटा स्ट्रक्चर"}
MINUTES = 5
ABOUT = {
    "oral-1": {"en": "Look at a linked list, listen, and answer aloud. The AI asks a cross question after each answer.",
               "hi": "Linked list देखिए, सुनिए और बोलकर जवाब दीजिए। हर जवाब के बाद AI एक और सवाल पूछता है।"},
    "oral-2": {"en": "Look at a stack, a queue and a tree, listen, and answer aloud, with cross questions.",
               "hi": "Stack, queue और tree देखिए, सुनिए और बोलकर जवाब दीजिए। साथ में और सवाल भी।"},
    "python-1": {"en": "Read a Python function, find its parts and change its arguments.",
                 "hi": "Python का फ़ंक्शन पढ़िए, उसके हिस्से पहचानिए और आर्ग्युमेंट बदलिए।"},
    "python-2": {"en": "Follow a condition in Python and change what the function returns.",
                 "hi": "Python की कंडीशन समझिए और फ़ंक्शन क्या रिटर्न करता है, वो बदलिए।"},
    "sql-1": {"en": "Read an SQL query, then filter and sort its rows.",
              "hi": "SQL क्वेरी पढ़िए, फिर डेटा को फ़िल्टर और सॉर्ट कीजिए।"},
    "sql-2": {"en": "Group rows in SQL, count them and filter the groups.",
              "hi": "SQL में डेटा को ग्रुप कीजिए, गिनिए और ग्रुप फ़िल्टर कीजिए।"},
    "javascript-1": {"en": "Read a JavaScript function with a loop and a condition.",
                     "hi": "लूप और कंडीशन वाला JavaScript फ़ंक्शन पढ़िए।"},
    "javascript-2": {"en": "Read JavaScript that loads data from a server and handles an error.",
                     "hi": "वो JavaScript पढ़िए जो सर्वर से डेटा लाती है और एरर संभालती है।"},
}

PYTHON_1 = '''def total_sales(orders, city):
    total = 0
    for order in orders:
        if order["city"] == city:
            total += order["amount"]
    return total
'''
PYTHON_2 = '''def top_students(marks, limit):
    passed = []
    for name, score in marks.items():
        if score >= limit:
            passed.append(name)
    return sorted(passed)
'''
SQL_1 = '''SELECT city, amount
FROM sales
WHERE amount > 100
ORDER BY amount;
'''
SQL_2 = '''SELECT city, SUM(amount) AS total
FROM sales
GROUP BY city;
'''
JAVASCRIPT_1 = '''function countOpen(orders) {
  let open = 0;
  for (const order of orders) {
    if (order.status === "open") {
      open += 1;
    }
  }
  return open;
}
'''
JAVASCRIPT_2 = '''async function loadCity(id) {
  const reply = await fetch("/api/cities/" + id);
  if (!reply.ok) {
    throw new Error("City not found");
  }
  const city = await reply.json();
  return city.name;
}
'''
SALES = [("Pune", 50), ("Pune", 700), ("Nashik", 300), ("Mumbai", 900), ("Pune", 120)]
NEW_NAMES = ["town", "place", "area"]


def _position(code: str, line: int, word: str) -> str:
    """"line:column" of a word, numbered the way the browser numbers them."""
    return "%d:%d" % (line, re.search(rf"\b{word}\b", code.splitlines()[line - 1]).start())


def _step(step_id, kind, seconds, en, hi, cue=None):
    """`seconds` starts after the instruction was heard: time to read the code, find the place and type.
    `hi` is Hinglish as people speak it, with English words in Devanagari so that the voice reads them well.
    `cue` is the one thing shown in writing: something that must be typed exactly. The rest is only spoken."""
    step = {"id": step_id, "kind": kind, "seconds": seconds, "prompt": {"en": en, "hi": hi}}
    return {**step, "cue": str(cue)} if cue is not None else step


def _python_1(rng):
    new = rng.choice(NEW_NAMES)
    steps = [
        _step("point-param", "point", 10,
              "Click on an argument of the function.",
              "फ़ंक्शन के किसी आर्ग्युमेंट पर क्लिक कीजिए।"),
        _step("point-total", "point", 12,
              "Now click the line that adds to the total.",
              "अब उस लाइन पर क्लिक कीजिए जो टोटल में ऐड करती है।"),
        _step("rename", "edit", 45,
              f"Rename the argument city to {new}, everywhere it is used.",
              f"आर्ग्युमेंट city का नाम बदलकर {new} कर दीजिए, जहाँ-जहाँ वो यूज़ हुआ है।", new),
        _step("remove-args", "edit", 30,
              "Now remove all the arguments from inside the function brackets.",
              "अब फ़ंक्शन के ब्रैकेट के अंदर से सारे आर्ग्युमेंट हटा दीजिए।"),
    ]
    private = {
        "point-param": {"targets": [_position(PYTHON_1, 1, "orders"), _position(PYTHON_1, 1, "city")]},
        "point-total": {"targets": ["5"]},
        "rename": {"check": "rename", "from": "city", "to": new},
        "remove-args": {"check": "no-args"},
    }
    return PYTHON_1, steps, private


def _python_2(rng):
    default = rng.choice([35, 40, 50])
    steps = [
        _step("point-condition", "point", 15,
              "Click the line that runs only when the condition is true.",
              "उस लाइन पर क्लिक कीजिए जो सिर्फ़ कंडीशन ट्रू होने पर चलती है।"),
        _step("point-sort", "point", 12,
              "Click the word that puts the names in order.",
              "उस वर्ड पर क्लिक कीजिए जो नामों को ऑर्डर में लगाता है।"),
        _step("default", "edit", 35,
              f"Give the argument limit a default value of {default}.",
              f"आर्ग्युमेंट limit को {default} की डिफ़ॉल्ट वैल्यू दीजिए।", default),
        _step("count", "edit", 60,
              "Change the function so it returns how many students passed, not their names.",
              "फ़ंक्शन को चेंज कीजिए ताकि वो नाम नहीं, पास हुए स्टूडेंट्स का काउंट रिटर्न करे।"),
    ]
    private = {
        "point-condition": {"targets": ["5"]},
        "point-sort": {"targets": [_position(PYTHON_2, 6, "sorted")]},
        "default": {"check": "default", "value": default},
        "count": {"check": "count"},
    }
    return PYTHON_2, steps, private


def _sql_1(rng):
    limit = rng.choice([200, 400, 500])
    big = f"SELECT city, amount FROM sales WHERE amount > {limit} ORDER BY amount"
    steps = [
        _step("point-table", "point", 10,
              "Click the name of the table this query reads.",
              "उस टेबल के नाम पर क्लिक कीजिए जिससे ये क्वेरी डेटा पढ़ती है।"),
        _step("point-filter", "point", 12,
              "Now click the line that filters the rows.",
              "अब उस लाइन पर क्लिक कीजिए जो डेटा को फ़िल्टर करती है।"),
        _step("filter", "edit", 30,
              f"Change the query to keep only amounts above {limit}.",
              f"क्वेरी चेंज कीजिए ताकि सिर्फ़ {limit} से ज़्यादा वाले अमाउंट रहें।", limit),
        _step("descending", "edit", 35,
              "Now show the largest amount first.",
              "अब सबसे बड़ा अमाउंट सबसे पहले दिखाइए।"),
    ]
    private = {
        "point-table": {"targets": [_position(SQL_1, 2, "sales")]},
        "point-filter": {"targets": ["3"]},
        "filter": {"check": "sql", "queries": [big], "ordered": False},
        # Accepted with or without the previous change, so one miss does not cost two.
        "descending": {"check": "sql", "ordered": True,
                       "queries": [big + " DESC", "SELECT city, amount FROM sales WHERE amount > 100 ORDER BY amount DESC"]},
    }
    return SQL_1, steps, private


def _sql_2(rng):
    steps = [
        _step("point-sum", "point", 10,
              "Click the function that adds the values up.",
              "उस फ़ंक्शन पर क्लिक कीजिए जो वैल्यूज़ को ऐड करता है।"),
        _step("point-group", "point", 15,
              "Click the line that makes one row for each city.",
              "उस लाइन पर क्लिक कीजिए जो हर सिटी का एक ही रिज़ल्ट बनाती है।"),
        _step("count", "edit", 45,
              "Change the query to count the sales in each city, instead of adding the amounts.",
              "क्वेरी चेंज कीजिए ताकि अमाउंट ऐड करने के बजाय हर सिटी की सेल्स का काउंट आए।"),
        _step("having", "edit", 60,
              "Now keep only the cities that have more than one sale.",
              "अब सिर्फ़ वो सिटी रखिए जिनमें एक से ज़्यादा सेल है।"),
    ]
    private = {
        "point-sum": {"targets": [_position(SQL_2, 1, "SUM")]},
        "point-group": {"targets": ["3"]},
        "count": {"check": "sql", "ordered": False, "queries": ["SELECT city, COUNT(*) FROM sales GROUP BY city", "SELECT COUNT(*), city FROM sales GROUP BY city"]},
        "having": {"check": "sql", "ordered": False, "anyColumn": True,
                   "queries": ["SELECT city FROM sales GROUP BY city HAVING COUNT(*) > 1"]},
    }
    return SQL_2, steps, private


def _javascript_1(rng):
    steps = [
        _step("js-name", "point", 10,
              "Click the name of this function.",
              "इस फ़ंक्शन के नाम पर क्लिक कीजिए।"),
        _step("js-loop", "point", 12,
              "Click the line that goes through the orders one by one.",
              "उस लाइन पर क्लिक कीजिए जो ऑर्डर्स को एक-एक करके देखती है।"),
        _step("js-condition", "point", 12,
              "Now click the line that checks if an order is open.",
              "अब उस लाइन पर क्लिक कीजिए जो चेक करती है कि ऑर्डर ओपन है या नहीं।"),
        _step("js-add", "point", 12,
              "Click the line that adds one to the count.",
              "उस लाइन पर क्लिक कीजिए जो काउंट में एक ऐड करती है।"),
    ]
    private = {
        "js-name": {"targets": [_position(JAVASCRIPT_1, 1, "countOpen")]},
        "js-loop": {"targets": ["3"]},
        "js-condition": {"targets": ["4"]},
        "js-add": {"targets": ["5"]},
    }
    return JAVASCRIPT_1, steps, private


def _javascript_2(rng):
    steps = [
        _step("js-request", "point", 12,
              "Click the line that asks the server for the city.",
              "उस लाइन पर क्लिक कीजिए जो सर्वर से सिटी मँगाती है।"),
        _step("js-error", "point", 15,
              "Click the line that stops the function with an error.",
              "उस लाइन पर क्लिक कीजिए जो एरर देकर फ़ंक्शन को रोक देती है।"),
        _step("js-json", "point", 15,
              "Now click the line that reads the JSON from the reply.",
              "अब उस लाइन पर क्लिक कीजिए जो रिप्लाई से JSON पढ़ती है।"),
        _step("js-return", "point", 12,
              "Click the line that gives the name back.",
              "उस लाइन पर क्लिक कीजिए जो नाम रिटर्न करती है।"),
    ]
    private = {
        "js-request": {"targets": ["2"]},
        "js-error": {"targets": ["4"]},
        "js-json": {"targets": ["6"]},
        "js-return": {"targets": ["7"]},
    }
    return JAVASCRIPT_2, steps, private


TESTS = {
    "python-1": ("python", 1, {"en": "Python: reading a function", "hi": "Python: फ़ंक्शन पढ़ना"}, _python_1),
    "python-2": ("python", 2, {"en": "Python: changing behaviour", "hi": "Python: काम बदलना"}, _python_2),
    "sql-1": ("sql", 1, {"en": "SQL: filtering rows", "hi": "SQL: डेटा फ़िल्टर करना"}, _sql_1),
    "sql-2": ("sql", 2, {"en": "SQL: grouping rows", "hi": "SQL: डेटा ग्रुप करना"}, _sql_2),
    "javascript-1": ("javascript", 1, {"en": "JavaScript: loops and conditions", "hi": "JavaScript: लूप और कंडीशन"}, _javascript_1),
    "javascript-2": ("javascript", 2, {"en": "JavaScript: data from a server", "hi": "JavaScript: सर्वर से डेटा"}, _javascript_2),
    "oral-1": ("datastructures", 1, {"en": "Oral test: linked lists", "hi": "ओरल टेस्ट: लिंक्ड लिस्ट"}, lambda _: oral.make(oral.LINKED_LISTS)),
    "oral-2": ("datastructures", 2, {"en": "Oral test: stack, queue and tree", "hi": "ओरल टेस्ट: स्टैक, क्यू और ट्री"}, lambda _: oral.make(oral.STACKS_AND_TREES)),
}


def catalog() -> list:
    return [{"id": key, "skill": skill, "level": level, "title": title, "badge": key, "about": ABOUT[key],
             "skillTitle": {"en": SKILLS[skill], "hi": SKILLS_HI[skill]}, "minutes": MINUTES,
             "steps": len(generate("catalog", key)["public"]["steps"])} for key, (skill, level, title, _) in TESTS.items()]


def generate(seed: str, test_id: str = "python-1") -> dict:
    code, steps, private = TESTS[test_id][3](random.Random(seed))
    return {
        "public": {"testId": test_id, "title": TESTS[test_id][2], "code": code, "steps": steps, "passMark": PASS_MARK},
        "private": private,
    }


def _function(code: str):
    return next((n for n in ast.parse(code).body if isinstance(n, ast.FunctionDef)), None)


def _arguments(function) -> list:
    a = function.args
    every = a.posonlyargs + a.args + a.kwonlyargs + [a.vararg, a.kwarg]
    return [item.arg for item in every if item]


def _is_count(value, function) -> bool:
    """len() of the passed list, sum() over a filter, or a variable that holds one or counts up in an if."""
    if isinstance(value, ast.Name):
        nodes = list(ast.walk(function))
        assigned = [n.value for n in nodes if isinstance(n, ast.Assign) and any(
            isinstance(t, ast.Name) and t.id == value.id for t in n.targets)]
        counts_up = any(
            isinstance(n, ast.AugAssign) and isinstance(n.op, ast.Add) and getattr(n.target, "id", "") == value.id
            and isinstance(n.value, ast.Constant) and n.value.value == 1
            for branch in nodes if isinstance(branch, ast.If) for n in ast.walk(branch)
        )
        if counts_up:
            return bool(assigned) and all(isinstance(a, ast.Constant) and a.value == 0 for a in assigned)
        return bool(assigned) and all(isinstance(a, ast.Call) and _is_count(a, function) for a in assigned)
    if not isinstance(value, ast.Call) or len(value.args) != 1:
        return False
    name, inside = getattr(value.func, "id", ""), value.args[0]
    filtered = any(isinstance(n, ast.comprehension) and n.ifs for n in ast.walk(inside))
    return (name == "len" and (filtered or "passed" in ast.dump(inside))) or (name == "sum" and filtered)


def _check_python(expected: dict, code: str) -> bool:
    kind = expected["check"]
    if kind == "no-args":
        # The body is left using missing names, so only the definition line has to be valid.
        line = re.search(r"^def\s+total_sales\b.*$", code, re.MULTILINE)
        function = _function(line.group(0) + "\n    pass\n") if line else None
        return function is not None and not _arguments(function)
    function = _function(code)
    if function is None:
        return False
    if kind == "rename":
        names = [n.id for n in ast.walk(function) if isinstance(n, ast.Name)]
        arguments = _arguments(function)
        return expected["to"] in arguments and expected["to"] in names and expected["from"] not in names + arguments
    if kind == "default":
        args = function.args.args
        defaults = dict(zip([a.arg for a in args][len(args) - len(function.args.defaults):], function.args.defaults))
        value = defaults.get("limit")
        return isinstance(value, ast.Constant) and value.value == expected["value"]
    if kind == "count":
        returns = [n.value for n in ast.walk(function) if isinstance(n, ast.Return) and n.value is not None]
        return bool(returns) and all(_is_count(r, function) for r in returns)
    return False


def _rows(query: str) -> list:
    db = sqlite3.connect(":memory:")
    try:
        db.execute("CREATE TABLE sales (city TEXT, amount INTEGER)")
        db.executemany("INSERT INTO sales VALUES (?, ?)", SALES)
        allowed = {sqlite3.SQLITE_SELECT, sqlite3.SQLITE_READ, sqlite3.SQLITE_FUNCTION}
        db.set_authorizer(lambda action, *_: sqlite3.SQLITE_OK if action in allowed else sqlite3.SQLITE_DENY)
        budget = iter(range(200))  # stops a query that would run for ever
        db.set_progress_handler(lambda: 0 if next(budget, None) is not None else 1, 1000)
        return db.execute(query).fetchmany(100)
    finally:
        db.close()


def _check_sql(expected: dict, code: str) -> bool:
    got = _rows(code)
    for query in expected["queries"]:
        want = _rows(query)
        columns = range(len(got[0])) if got and expected.get("anyColumn") else []
        for mine in [got] + [[(row[c],) for row in got] for c in columns]:
            if (mine == want) if expected["ordered"] else (sorted(mine, key=repr) == sorted(want, key=repr)):
                return True
    return False


def check(private: dict, step_id: str, answer: dict) -> bool:
    expected = private.get(step_id)
    if expected is None or "oral" in expected:  # spoken answers go to oral.answer
        return False
    if "targets" in expected:
        target = str(answer.get("target", ""))
        return target in expected["targets"] or target.split(":")[0] in expected["targets"]
    code = str(answer.get("code", ""))[:5000]
    try:
        return _check_sql(expected, code) if expected["check"] == "sql" else _check_python(expected, code)
    except (SyntaxError, ValueError, RecursionError, MemoryError, sqlite3.Error, sqlite3.Warning):
        return False
