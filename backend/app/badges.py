"""Badges: what a student has proved, worked out from their passed live tests.

Nothing is stored. A badge disappears by itself if a reviewer stops a test from counting.

- A skill badge is one test: skill and level. Its id is the test's id. A higher level
  also covers the lower ones, so SQL level 2 is enough for a job that asks for level 1.
- A count badge ("tests-2") is for passing that many different tests.
"""
from typing import Any

from app.models import LiveTest

COUNTS = ("clear", "cleared")  # review states in which a passed test can be used
WAITING = ("processing", "needs_review")
SKILLS = {"sql": "SQL"}  # names that are not just a capital letter


def actions_done(test: LiveTest) -> int:
    return sum(1 for state in test.steps.values() if state.get("passed"))


def test_state(tests: list[LiveTest], pass_mark: int = 3) -> str:
    """Where one student stands on one test, over all their tries."""
    good = [t for t in tests if t.finished_at is not None and actions_done(t) >= pass_mark]
    if any(t.review_status in COUNTS for t in good):
        return "passed"
    if any(t.review_status in WAITING for t in good):
        return "checking"
    return "not_passed"


def all_badges(tests: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Every badge an employer can ask for, from the test catalog."""
    badges = []
    for test in sorted(tests, key=lambda t: (t["skill"], t["level"])):
        skill = SKILLS.get(test["skill"], test["skill"].capitalize())
        badges.append({
            "id": test["id"], "kind": "skill", "skill": test["skill"], "level": test["level"],
            "title": {"en": f"{skill} · Level {test['level']}", "hi": f"{skill} · लेवल {test['level']}"},
            "about": test["title"],
        })
    for count in range(2, len(tests) + 1):
        badges.append({
            "id": f"tests-{count}", "kind": "count", "count": count,
            "title": {"en": f"{count} tests passed", "hi": f"{count} टेस्ट पास"},
            "about": {"en": f"Passed any {count} different tests", "hi": f"कोई भी {count} अलग टेस्ट पास किए"},
        })
    return badges


def badge_states(tests: list[dict[str, Any]], rows: list[LiveTest], pass_mark: int = 3) -> dict[str, str]:
    """passed, checking or not_passed for every badge, for one student's tests."""
    each = {t["id"]: test_state([r for r in rows if r.test_id == t["id"]], pass_mark) for t in tests}
    passed = sum(state == "passed" for state in each.values())
    maybe = passed + sum(state == "checking" for state in each.values())
    states = {}
    for badge in all_badges(tests):
        if badge["kind"] == "count":
            enough, possible = passed >= badge["count"], maybe >= badge["count"]
        else:
            covering = {each[t["id"]] for t in tests if t["skill"] == badge["skill"] and t["level"] >= badge["level"]}
            enough, possible = "passed" in covering, "checking" in covering
        states[badge["id"]] = "passed" if enough else "checking" if possible else "not_passed"
    return states


def top_badges(tests: list[dict[str, Any]], states: dict[str, str]) -> list[str]:
    """The badges worth showing: the highest level of each skill and the highest count."""
    best: dict[str, dict[str, Any]] = {}
    for badge in all_badges(tests):  # lowest first, so a later one is higher
        if states[badge["id"]] == "passed":
            best[badge.get("skill", "count")] = badge
    return [badge["id"] for badge in best.values()]
