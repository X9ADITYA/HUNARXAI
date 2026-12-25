"""The live code test: which actions are asked for, and whether each one was done.

`public` goes to the browser. `private` stays on the server and holds the answers.
"""
import ast
import random
import re

FUNCTION = "total_sales"
CODE = '''def total_sales(orders, city):
    total = 0
    for order in orders:
        if order["city"] == city:
            total += order["amount"]
    return total
'''
NEW_NAMES = ["town", "place", "area"]


def _targets() -> dict:
    """Which pieces of the code count, as "line:column" or a whole "line"."""
    function = ast.parse(CODE).body[0]
    total_line = next(n.lineno for n in ast.walk(function) if isinstance(n, ast.AugAssign))
    return {
        "point-param": ["%d:%d" % (a.lineno, a.col_offset) for a in function.args.args],
        "point-total": [str(total_line)],
    }


def generate(seed: str) -> dict:
    new_name = random.Random(seed).choice(NEW_NAMES)
    targets = _targets()

    def step(step_id, kind, seconds, en, hi):
        return {"id": step_id, "kind": kind, "seconds": seconds, "prompt": {"en": en, "hi": hi}}

    steps = [
        step("point-param", "point", 5,
             "Take your mouse over an argument of the function, and hold it there.",
             "अपना माउस फ़ंक्शन के किसी आर्ग्युमेंट पर ले जाइए और वहीं रोकिए।"),
        step("point-total", "point", 5,
             "Now point at the line that adds to the total.",
             "अब उस लाइन पर माउस ले जाइए जो टोटल में जोड़ती है।"),
        step("rename", "edit", 30,
             f"Rename the argument city to {new_name}, everywhere it is used.",
             f"आर्ग्युमेंट city का नाम बदलकर {new_name} कीजिए, हर उस जगह जहाँ वह इस्तेमाल हुआ है।"),
        step("remove-args", "edit", 20,
             "Now remove all the arguments from inside the function brackets.",
             "अब फ़ंक्शन के ब्रैकेट के अंदर से सारे आर्ग्युमेंट हटा दीजिए।"),
    ]
    private = {
        "point-param": {"targets": targets["point-param"]},
        "point-total": {"targets": targets["point-total"]},
        "rename": {"from": "city", "to": new_name},
        "remove-args": {},
    }
    return {"public": {"code": CODE, "steps": steps}, "private": private}


def _function(code: str):
    for node in ast.parse(code).body:
        if isinstance(node, ast.FunctionDef) and node.name == FUNCTION:
            return node
    return None


def _arguments(function) -> list:
    a = function.args
    every = a.posonlyargs + a.args + a.kwonlyargs + [a.vararg, a.kwarg]
    return [item.arg for item in every if item]


def check(private: dict, step_id: str, answer: dict) -> bool:
    expected = private.get(step_id)
    if expected is None:
        return False
    if "targets" in expected:
        target = str(answer.get("target", ""))
        return target in expected["targets"] or target.split(":")[0] in expected["targets"]

    code = str(answer.get("code", ""))[:5000]
    try:
        if step_id == "rename":
            function = _function(code)
            if function is None or expected["to"] not in _arguments(function):
                return False
            names = [n.id for n in ast.walk(function) if isinstance(n, ast.Name)]
            return expected["from"] not in names + _arguments(function) and expected["to"] in names
        # Removing the arguments leaves the body using missing names, or unfinished,
        # so only the definition line has to be valid.
        line = re.search(rf"^def\s+{FUNCTION}\b.*$", code, re.MULTILINE)
        if not line:
            return False
        function = _function(line.group(0) + "\n    pass\n")
        return function is not None and not _arguments(function)
    except (SyntaxError, ValueError, RecursionError):
        return False
