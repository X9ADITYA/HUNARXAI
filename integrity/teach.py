"""Teach the AI: a student teaches, the AI asks one doubt per step like a learner, then reports.

Speech is written down by hearing.py. Nothing here runs the student's code, and nothing changes a score.
"""
import base64

import hearing
import judge0
import review
from peer import _wrap

MAX_TEXT = 4000  # per field sent to the AI
MAX_ITEMS = 6

# Asked when the AI is unreachable. Picked by a word in the step title, in the contract's step order.
FIXED = (
    ("does", {"en": "In one or two lines, what problem does this code solve, and who would use it?",
              "hi": "एक-दो line में बताइए, ये code कौन सी problem solve करता है और इसे कौन use करेगा?"}),
    ("walk", {"en": "Pick one line of your code. What would go wrong if we removed it?",
              "hi": "अपने code की कोई एक line चुनिए। अगर उसे हटा दें तो क्या गड़बड़ होगी?"}),
    ("edge", {"en": "What happens if the input is empty or unexpected, and why?",
              "hi": "अगर input empty या unexpected हो तो क्या होगा, और क्यों?"}),
)
OTHER = {"en": "Can you give one more example that shows how this works?",
         "hi": "क्या आप एक और example देकर बता सकते हैं कि ये कैसे काम करता है?"}


def _language(lang: str) -> str:
    if lang == "hi":
        return "Write in Hinglish: Hindi in Devanagari, with every coding word in English letters. "
    return "Write in simple English. "


def hear(lang: str, audio_base64: str, mime_type: str) -> dict:
    """{heard}. Empty when there is no audio or speech recognition is unavailable."""
    if not audio_base64:
        return {"heard": ""}
    try:
        reply = hearing.transcribe(audio_base64, lang, mime_type or "audio/webm", mixed=True)
    except judge0.RunnerBusy:
        return {"heard": ""}
    return {"heard": reply["text"].strip()}


def _fixed(lang: str, step_title: str) -> str:
    title = str(step_title).lower()
    asked = next((q for word, q in FIXED if word in title), OTHER)
    return asked["hi" if lang == "hi" else "en"]


def doubt(lang: str, topic, step_title: str, code: str, notes: str, output: str,
          audio_base64: str = "", mime_type: str = "") -> dict:
    heard = hear(lang, audio_base64, mime_type)["heard"]
    question = None
    if any(text.strip() for text in (heard, code, notes)):
        said = {"spoken": heard[:MAX_TEXT], "code": code[:MAX_TEXT], "notes": notes[:MAX_TEXT],
                "output": output[:MAX_TEXT]}
        prompt = (
            "You are a curious beginner. A student is teaching you a programming topic, one step at a time. Ask one "
            "short doubt about something they actually said, typed or ran in this step, the way a real learner would: "
            "why it works, or what happens if one concrete thing changes. One question only, answerable aloud in 30 "
            "seconds. Do not correct them, praise them or give away the answer. The speech comes from speech "
            "recognition, so ignore odd spellings. " + _language(lang) + "\n"
            + _wrap({"topic": topic, "step": step_title}) + _wrap(said)
            + 'Reply as JSON: {"question": "..."}'
        )
        reply = review._ask([{"text": prompt}], (review.SARVAM_CHAT, review.QUICK[0]), timeout=8)
        asked = reply.get("question")
        if isinstance(asked, str) and 10 <= len(asked.strip()) <= 300:
            question = asked.strip()
    return {"heard": heard, "question": question or _fixed(lang, step_title)}


def _read_report(reply: dict):
    score = reply.get("score")
    if isinstance(score, bool) or not isinstance(score, (int, float)) or not 0 <= score <= 100:
        return None
    result = {"score": round(score)}
    for name in ("explained", "mistakes", "missed"):
        items = reply.get(name)
        if not isinstance(items, list) or not all(isinstance(item, str) for item in items):
            return None
        result[name] = [item.strip()[:300] for item in items if item.strip()][:MAX_ITEMS]
    return result


def report(lang: str, topic, steps: list) -> dict:
    """{score, explained, mistakes, missed}. Raises RunnerBusy (503) when no AI gives a usable one."""
    # The starter code is not the student's own words, so code alone does not count as teaching.
    if not any(str(step.get(k) or "").strip() for step in steps for k in ("heard", "notes", "answer")):
        nothing = ("कोई explanation record नहीं हुआ।" if lang == "hi" else "No explanation was recorded.")
        return {"score": 0, "explained": [], "mistakes": [], "missed": [nothing]}
    said = [{key: str(value or "")[:MAX_TEXT] for key, value in step.items()} for step in steps[:3]]
    prompt = (
        "A student taught a programming topic to a beginner in three steps: what the code does, a walk through the "
        "code, and running it with an edge case. For each step you get what they said (heard), their code, notes "
        "and run output, the learner's doubt (question) and their reply (answer). Give a score from 0 to 100 for how "
        "correct and complete the teaching was. List what they explained well, what they said that is wrong (with "
        "the correction) and what important points they missed. Short sentences, at most "
        f"{MAX_ITEMS} per list; a list may be empty. Judge only what the student showed; ignore grammar, accent, "
        "mixing Hindi with English and speech recognition mistakes. " + _language(lang) + "\n"
        + _wrap({"topic": topic, "steps": said})
        + 'Reply as JSON: {"score": 0, "explained": ["..."], "mistakes": ["..."], "missed": ["..."]}'
    )
    for model in (review.SARVAM_CHAT, *review.CAREFUL):
        result = _read_report(review._ask([{"text": prompt}], (model,), timeout=40))
        if result:
            return result
    raise judge0.RunnerBusy("The report could not be written")
