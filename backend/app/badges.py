"""Badges: what a student has proved, worked out from their passed live tests.

Nothing is stored. A badge disappears by itself if a reviewer stops a test from counting.

- A skill badge is one test: skill and level. Its id is the test's id. A higher level
  also covers the lower ones, so SQL level 2 is enough for a job that asks for level 1.
- A person can approve a try whose score was too low, when the student asks for it.
- A count badge ("tests-2") is for passing that many different tests.
- The Teach the AI badge is for finishing a lesson (or, earlier, a group discussion). The AI's score never
  decides it. Its id is still "discussion", so jobs that ask for it and students who have it keep it.
"""
from typing import Any

from app.models import LiveTest

COUNTS = ("clear", "cleared")  # review states in which a passed test can be used
APPROVED = "approved"  # a person gave the badge although the score was too low; the score stays as it is
REQUESTED = "requested"  # the student asked for that person: the only way to a human review
WAITING = ("processing", REQUESTED)
DISCUSSION = "discussion"  # shown as "Teach the AI"
SKILLS = {"sql": "SQL", "javascript": "JavaScript", "datastructures": "Data structures"}  # names that are not just a capital letter


def actions_done(test: LiveTest) -> int:
    return sum(1 for state in test.steps.values() if state.get("passed"))


def counts(test: LiveTest, pass_mark: int = 3) -> bool:
    """Whether this one try earns its badge."""
    if test.finished_at is None:
        return False
    return test.review_status == APPROVED or (test.review_status in COUNTS and actions_done(test) >= pass_mark)


def test_state(tests: list[LiveTest], pass_mark: int = 3) -> str:
    """Where one student stands on one test, over all their tries."""
    if any(counts(t, pass_mark) for t in tests):
        return "passed"
    if any(t.finished_at is not None and t.review_status in WAITING
           and (t.review_status == REQUESTED or actions_done(t) >= pass_mark) for t in tests):
        return "checking"
    return "not_passed"


def test_states(tests: list[dict[str, Any]], rows: list[LiveTest], pass_mark: int = 3) -> dict[str, str]:
    """Every test on its own; a higher level does not count for a lower one here."""
    return {t["id"]: test_state([r for r in rows if r.test_id == t["id"]], pass_mark) for t in tests}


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
    badges.append({
        "id": DISCUSSION, "kind": "discussion",
        "title": {"en": "Teach the AI", "hi": "AI को पढ़ाइए"},
        "about": {"en": "Explained code aloud and answered doubts about it", "hi": "कोड बोलकर समझाया और उस पर डाउट के जवाब दिए"},
    })
    return badges


def badge_states(tests: list[dict[str, Any]], rows: list[LiveTest], pass_mark: int = 3, discussion: str = "not_passed") -> dict[str, str]:
    """passed, checking or not_passed for every badge, for one student's tests."""
    each = test_states(tests, rows, pass_mark)
    passed = sum(state == "passed" for state in each.values())
    maybe = passed + sum(state == "checking" for state in each.values())
    states = {}
    for badge in all_badges(tests):
        if badge["kind"] == "discussion":
            states[badge["id"]] = discussion
            continue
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
            best[badge.get("skill", badge["kind"])] = badge
    return [badge["id"] for badge in best.values()]


def tests_to_take(tests: list[dict[str, Any]], wanted: list[str], states: dict[str, str], each: dict[str, str]) -> list[str]:
    """What a student still has to take for a job, in order: test ids, then Teach the AI.

    A test that waits for its check is not asked for again, and one level covers the lower ones.
    """
    badges = {badge["id"]: badge for badge in all_badges(tests)}
    missing = [badges[b] for b in wanted if b in badges and states.get(b, "not_passed") == "not_passed"]
    highest: dict[str, dict[str, Any]] = {}
    for badge in missing:
        if badge["kind"] == "skill" and badge["level"] > highest.get(badge["skill"], {"level": 0})["level"]:
            highest[badge["skill"]] = badge
    take = [badge["id"] for badge in highest.values()]
    count = max((badge["count"] for badge in missing if badge["kind"] == "count"), default=0)
    ordered = sorted(tests, key=lambda t: (t["level"], t["skill"]))
    have = sum(state != "not_passed" for state in each.values())
    for test in ordered:
        if have + len(take) >= count:
            break
        if each[test["id"]] == "not_passed" and test["id"] not in take:
            take.append(test["id"])
    take.sort(key=[t["id"] for t in ordered].index)
    return take + [DISCUSSION] * any(badge["kind"] == "discussion" for badge in missing)
