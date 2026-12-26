"""One live code test as it happened, for the reviewer and for the student who took it."""
import math
from typing import Any

from app.models import LiveTest

# What the replay uses from a student's log. The student's browser wrote it, so every value is checked.
_STEP_EVENTS = {"select", "pick", "typed", "step_spoken", "step_open", "step_done", "step_missed", "repeat", "doubt_started", "question_answered", "voice"}
_REPLAYED = _STEP_EVENTS | {"looked_away", "pointer", "tab_hidden", "no_face", "multiple_faces", "paste_blocked", "camera_on", "camera_off"}
_NUMBERS = {"x": (0, 1), "y": (0, 1), "line": (-1, 1000), "col": (-1, 1000), "seconds": (0, 36_000), "length": (0, 1_000_000)}
_TEXTS = {"code": 5000, "text": 500, "target": 20, "who": 20}


def _number(value: Any, low: float, high: float) -> float | None:
    good = isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and low <= value <= high
    return value if good else None


def _replay_event(entry: Any, step_ids: set[str]) -> dict[str, Any] | None:
    if not isinstance(entry, dict) or not isinstance(entry.get("type"), str) or entry["type"] not in _REPLAYED:
        return None
    kind, at = entry["type"], _number(entry.get("t"), 0, 86_400_000)
    if at is None:
        return None
    clean: dict[str, Any] = {"t": at, "type": kind}
    if kind in _STEP_EVENTS:
        if not isinstance(entry.get("step"), str) or entry["step"] not in step_ids:
            return None
        clean["step"] = entry["step"]
    for name, limits in _NUMBERS.items():
        if (value := _number(entry.get(name), *limits)) is not None:
            clean[name] = value
    for name, longest in _TEXTS.items():
        if isinstance(entry.get(name), str):
            clean[name] = entry[name][:longest]
    if kind == "pick":
        clean.update(passed=entry.get("passed") is True, auto=entry.get("auto") is True)
    needed = {"pointer": ("x", "y"), "typed": ("code",), "select": ("target",), "pick": ("target",)}.get(kind, ())
    return clean if all(name in clean for name in needed) else None


def replay_of(test: LiveTest) -> dict[str, Any]:
    """The mouse, the answers and the typing, in the order they happened. Never the right answers."""
    steps = [{"id": s["id"], "kind": s["kind"], "prompt": s["prompt"]} for s in test.public["steps"]]
    for step, shown in zip(steps, test.public["steps"]):
        if shown["kind"] == "oral":
            step |= {"visual": shown["visual"], "heard": test.steps.get(step["id"], {}).get("heard")}
    ids = {s["id"] for s in steps}
    events = [clean for entry in test.events or [] if (clean := _replay_event(entry, ids))]
    return {"code": test.public["code"], "steps": steps, "events": sorted(events, key=lambda e: e["t"])}
