"""The fixed rules of the peer teaching test: who teaches what, when, and which Sundays. No database here."""
from datetime import datetime, time, timedelta, timezone
from typing import Any

IST = timezone(timedelta(hours=5, minutes=30))
SUNDAY_SLOTS = ((11, "web"), (16, "data"), (19, "web"))

SUBJECTS = {
    "web": [{"en": "Frontend", "hi": "फ्रंटएंड"}, {"en": "Backend", "hi": "बैकएंड"}],
    "python": [{"en": "Python basics", "hi": "पाइथन बेसिक्स"}],
    "data": [{"en": "Python", "hi": "पाइथन"}, {"en": "SQL", "hi": "एसक्यूएल"}],
}

SEGMENT_SECONDS = {"full": 20, "quick": 8}
SECONDS = {
    "full": {"prepare": 60, "teach": 300, "doubts": 300, "explain": 75, "answer": 45},
    "quick": {"prepare": 15, "teach": 40, "doubts": 30, "explain": 30, "answer": 25},
}
# Kind, and the position in the pair of the student who teaches.
ROUND_PHASES = (
    ("prepare", None), ("teach", 0), ("doubts", 0), ("teach", 1), ("doubts", 1), ("explain", None), ("answer", None),
)

PAIRS = {1: ((0, 1), (2, 3)), 2: ((0, 2), (1, 3))}
TEACHES = {1: (0, 1, 2, 3), 2: (1, 0, 3, 2)}  # the topic of each slot


def group_sizes(students: int) -> list[int]:
    """Fours, then a pair. One student left over gets no group."""
    return [4] * (students // 4) + ([2] if students % 4 >= 2 else [])


def pair_of(round_number: int, slot: int) -> tuple[int, int]:
    return next(pair for pair in PAIRS[round_number] if slot in pair)


def partner_of(round_number: int, slot: int) -> int:
    first, second = pair_of(round_number, slot)
    return second if slot == first else first


def teacher_of(phase: dict[str, Any], slot: int) -> int | None:
    """The slot that teaches in this student's pair, or None when nobody does."""
    return None if phase["teacher"] is None else pair_of(phase["round"], slot)[phase["teacher"]]


def topic_of(phase: dict[str, Any], slot: int) -> int:
    """The challenge this student deals with in the phase."""
    who = teacher_of(phase, slot)
    if who is None:
        who = slot if phase["kind"] == "prepare" else partner_of(phase["round"], slot)
    return TEACHES[phase["round"]][who]


def total_seconds(pace: str, rounds: int = 2) -> int:
    return rounds * sum(SECONDS[pace][kind] for kind, _ in ROUND_PHASES)


def build_plan(start: datetime, pace: str, size: int) -> list[dict[str, Any]]:
    plan: list[dict[str, Any]] = []
    for number in range(1, 3 if size == 4 else 2):
        for kind, teacher in ROUND_PHASES:
            end = start + timedelta(seconds=SECONDS[pace][kind])
            plan.append({"index": len(plan), "kind": kind, "round": number, "teacher": teacher,
                         "startsAt": start.isoformat(), "endsAt": end.isoformat()})
            start = end
    return plan


def end_early(plan: list[dict[str, Any]], index: int, now: datetime, *, everything: bool = False) -> list[dict[str, Any]]:
    """A new plan in which this phase ends now, and the later ones start sooner (or not at all)."""
    saved = ends(plan[index]) - now
    changed = [dict(phase) for phase in plan]
    changed[index]["endsAt"] = now.isoformat()
    for phase in changed[index + 1:]:
        begin, end = (now, now) if everything else (starts(phase) - saved, ends(phase) - saved)
        phase.update(startsAt=begin.isoformat(), endsAt=end.isoformat())
    return changed


def may_end(phase: dict[str, Any], slot: int) -> set[int]:
    """Who has to agree before the phase ends early: the one whose turn it is, or both."""
    pair = pair_of(phase["round"], slot)
    teacher = teacher_of(phase, slot)
    if phase["kind"] == "teach":
        return {teacher}
    if phase["kind"] == "doubts":
        return set(pair) - {teacher}
    return set(pair)


def starts(phase: dict[str, Any]) -> datetime:
    return datetime.fromisoformat(phase["startsAt"])


def ends(phase: dict[str, Any]) -> datetime:
    return datetime.fromisoformat(phase["endsAt"])


def current_phase(plan: list[dict[str, Any]], now: datetime) -> dict[str, Any] | None:
    return next((phase for phase in plan if starts(phase) <= now < ends(phase)), None)


def question_key(phase_index: int, slot: int) -> str:
    return f"{phase_index}:{slot}"


def part_kind(phase: dict[str, Any], slot: int) -> str | None:
    """What this student's own words in the phase are used for in the report."""
    kind = phase["kind"]
    teaching = teacher_of(phase, slot) == slot
    if kind == "teach":
        return "teach" if teaching else None
    if kind == "doubts":
        return "answer_doubts" if teaching else "ask"
    return None if kind == "prepare" else kind


def build_parts(plan: list[dict[str, Any]], slot: int, questions: dict[str, Any], texts: dict[int, str]) -> list[dict[str, Any]]:
    parts = []
    for phase in plan:
        kind = part_kind(phase, slot)
        if kind is not None:
            asked = questions.get(question_key(phase["index"], slot)) if kind in ("answer_doubts", "answer") else None
            parts.append({"kind": kind, "round": phase["round"], "topic": topic_of(phase, slot),
                          "question": asked, "text": texts.get(phase["index"], "")})
    return parts


def sunday_slots(now: datetime) -> list[tuple[datetime, str]]:
    """The slots still to come on the next two Sundays that have any."""
    today = now.astimezone(IST).date()
    sunday = today + timedelta(days=(6 - today.weekday()) % 7)
    days = []
    for week in range(3):
        day = sunday + timedelta(weeks=week)
        slots = [(datetime.combine(day, time(hour), IST).astimezone(timezone.utc), track) for hour, track in SUNDAY_SLOTS]
        days.append([slot for slot in slots if slot[0] > now])
    return [slot for day in [d for d in days if d][:2] for slot in day]
