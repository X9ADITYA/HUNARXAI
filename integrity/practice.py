"""Data for the three lesson practice tasks. Ids match backend/app/seed.py."""
_SALES = {
    "name": "sales",
    "columns": ["id", "city", "amount"],
    "rows": [[1, "Nashik", 450], [2, "Pune", 900], [3, "Nashik", 300], [4, "Nagpur", 700], [5, "Pune", None]],
}


def _question(expected, ordered=False):
    test = {"name": "Sample 1", "sample": True, "data": {"tables": [_SALES]}, "expected": expected}
    return {"type": "sql", "ordered": ordered, "tests": [test]}


PRACTICE = {
    "practice-lesson-1": _question(_SALES["rows"]),
    "practice-lesson-2": _question([["Nashik"], ["Pune"], ["Nagpur"]]),
    "practice-lesson-3": _question([["Nashik", 750], ["Pune", 900], ["Nagpur", 700]]),
}
