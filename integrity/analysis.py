"""A short written analysis of one student's test results, for the admin panel.

The score is worked out by the backend. The AI only says in words what the results show,
and without it the same is said from the numbers alone.
"""
import json

import review

MAX_ITEMS = 4


def _plain(tests, discussions) -> dict:
    items = [(t["name"], t["score"]) for t in tests]
    items += [(f"group discussion ({d['subjects']})", d["score"]) for d in discussions]
    items.sort(key=lambda item: -item[1])
    return {
        "summary": "Results: " + ", ".join(f"{name} {score}%" for name, score in items) + ".",
        "strengths": [f"{name}: {score}%" for name, score in items if score >= 75][:MAX_ITEMS],
        "toPractise": [f"{name}: {score}%" for name, score in reversed(items) if score < 75][:MAX_ITEMS],
        "aiReviewed": False,
    }


def _lines(value) -> list | None:
    if not isinstance(value, list) or not all(isinstance(line, str) and 5 <= len(line.strip()) <= 300 for line in value):
        return None
    return [line.strip() for line in value][:MAX_ITEMS]


def analyse(tests: list, discussions: list) -> dict:
    results = {name: found for name, found in (("codeTests", tests), ("groupDiscussions", discussions)) if found}
    prompt = (
        "You help a person who reviews students' test results. Say in simple English what these results show about one "
        "student. In a code test the student hears a short spoken instruction and has to click the right place in "
        "the code or edit it before the timer ends; repeats is how often they heard it again. In an oral test they see a "
        "picture, hear a question about it and answer aloud. In a group discussion "
        "they teach another student aloud and explain what they were taught.\n"
        "Use only what is in the results. Name the concept behind a done or missed task, not the task's words. Never "
        "guess about the person, their background, their honesty or their English. Never recommend hiring or rejecting. "
        "Never mention a kind of test that is not listed. Few results prove little: say so when there are only one or two.\n"
        f"Results: {json.dumps(results, ensure_ascii=False)}\n"
        'Reply as JSON: {"summary": "2 or 3 short sentences", "strengths": ["up to 3 short points, each with its proof '
        'from the results"], "toPractise": ["up to 3 short points, each with one thing to practise"]}'
    )
    reply = review._ask([{"text": prompt}], (review.SARVAM_CHAT, *review.CAREFUL), timeout=20)
    summary, strengths, practise = reply.get("summary"), _lines(reply.get("strengths")), _lines(reply.get("toPractise"))
    if not isinstance(summary, str) or not 20 <= len(summary.strip()) <= 900 or strengths is None or practise is None:
        return _plain(tests, discussions)
    return {"summary": summary.strip(), "strengths": strengths, "toPractise": practise, "aiReviewed": True}
