"""Rotation, phases and Sunday slots of the peer teaching test. No database."""
from datetime import datetime, timedelta, timezone

import pytest

from app import peer_plan as rules

START = datetime(2026, 12, 27, 5, 30, tzinfo=timezone.utc)


def phase(plan, round_number, kind, teacher=None):
    return next(p for p in plan if (p["round"], p["kind"], p["teacher"]) == (round_number, kind, teacher))


def test_rotation_is_the_table():
    plan = rules.build_plan(START, "full", 4)
    teaches = {n: [rules.topic_of(phase(plan, n, "prepare"), s) for s in range(4)] for n in (1, 2)}
    explains = {n: [rules.topic_of(phase(plan, n, "explain"), s) for s in range(4)] for n in (1, 2)}
    assert teaches == {1: [0, 1, 2, 3], 2: [1, 0, 3, 2]}
    assert explains == {1: [1, 0, 3, 2], 2: [3, 2, 1, 0]}
    assert teaches[2] == explains[1]  # everyone passes on what they were just taught
    assert [rules.partner_of(1, s) for s in range(4)] == [1, 0, 3, 2]
    assert [rules.partner_of(2, s) for s in range(4)] == [2, 3, 0, 1]
    assert [rules.teacher_of(phase(plan, 2, "teach", 1), s) for s in range(4)] == [2, 3, 2, 3]
    assert [rules.topic_of(phase(plan, 2, "doubts", 0), s) for s in range(4)] == [1, 0, 1, 0]


@pytest.mark.parametrize("students, sizes", [(0, []), (1, []), (2, [2]), (3, [2]), (4, [4]), (5, [4]), (6, [4, 2]), (7, [4, 2]), (40, [4] * 10)])
def test_group_sizes(students, sizes):
    assert rules.group_sizes(students) == sizes


@pytest.mark.parametrize("pace, minutes", [("full", 46), ("quick", 7)])
def test_phases_at_their_boundaries(pace, minutes):
    plan = rules.build_plan(START, pace, 4)
    assert len(plan) == 14 and len(rules.build_plan(START, pace, 2)) == 7
    assert rules.current_phase(plan, START - timedelta(microseconds=1)) is None
    for before, after in zip(plan, plan[1:]):
        assert rules.ends(before) == rules.starts(after)
        assert rules.current_phase(plan, rules.starts(after) - timedelta(microseconds=1)) == before
        assert rules.current_phase(plan, rules.starts(after)) == after
    assert rules.ends(plan[-1]) == START + timedelta(minutes=minutes)
    assert rules.current_phase(plan, rules.ends(plan[-1])) is None


def test_parts_of_the_report():
    plan = rules.build_plan(START, "full", 2)
    asked = {"en": "Why?", "hi": "क्यों?"}
    parts = rules.build_parts(plan, 0, {"2:0": asked, "4:1": asked, "6:0": None}, {1: "I teach", 4: "I ask"})
    assert [(p["kind"], p["topic"], p["question"], p["text"]) for p in parts] == [
        ("teach", 0, None, "I teach"), ("answer_doubts", 0, asked, ""), ("ask", 1, None, "I ask"),
        ("explain", 1, None, ""), ("answer", 1, None, ""),
    ]


def test_the_next_two_sundays():
    sunday = [(5, 30, "web"), (10, 30, "data"), (13, 30, "web")]
    slots = rules.sunday_slots(datetime(2026, 12, 25, tzinfo=timezone.utc))
    assert [(s.day, s.hour, s.minute, t) for s, t in slots] == [(27, *s) for s in sunday] + [(3, *s) for s in sunday]
    # On a Sunday only the slots still to come count; after the last one the next week takes its place.
    assert [s.day for s, _ in rules.sunday_slots(START)] == [27, 27, 3, 3, 3]
    assert [s.day for s, _ in rules.sunday_slots(START.replace(hour=14))] == [3, 3, 3, 10, 10, 10]
    # Saturday 19:00 UTC is already Sunday in India.
    assert rules.sunday_slots(datetime(2026, 12, 26, 19, tzinfo=timezone.utc))[0][0] == START
