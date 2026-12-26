import json
from pathlib import Path
from typing import Any

import httpx

from app.config import get_settings


EXAMPLES = Path(__file__).resolve().parents[2] / "contracts" / "examples"


class IntegrityUnavailable(Exception):
    pass


def _fake_result() -> dict[str, Any]:
    path = EXAMPLES / "internal-run-result.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return {"status": "ok", "stdout": "1", "stderr": "", "tests": [{"name": "Sample 1", "passed": True}]}


def _fake_peer(path: str, payload: dict[str, Any]) -> dict[str, Any]:
    if path == "/integrity/peer/transcribe":
        return {"text": "This is a sample transcript.", "source": "fake"}
    if path == "/integrity/peer/question":
        return {"question": {"en": "Can you give one more example?", "hi": "क्या आप एक और उदाहरण दे सकते हैं?"}, "source": "fake"}
    if path == "/integrity/peer/report":
        blank = {"en": "Not assessed.", "hi": "मूल्यांकन नहीं हुआ।"}
        report = {
            "aiReviewed": False,
            "skills": [{"id": s, "percent": None, "note": blank} for s in ("teaching", "learning", "passing_on", "doubts")],
            "topics": [],
            "summary": blank,
        }
        return {"reports": [{"slot": student["slot"], "report": report} for student in payload["students"]]}
    names = [("Frontend", "फ्रंटएंड"), ("Backend", "बैकएंड")] if payload["track"] == "web" else [("Python", "पाइथन"), ("SQL", "एसक्यूएल")]
    return {
        "source": "bank",
        "challenges": [
            {
                "public": {
                    "subject": {"en": names[n % 2][0], "hi": names[n % 2][1]},
                    "title": {"en": f"Sample topic {n + 1}", "hi": f"नमूना विषय {n + 1}"},
                    "task": {"en": "Explain this topic with one example.", "hi": "इस विषय को एक उदाहरण से समझाइए।"},
                    "code": "",
                },
                "private": {
                    "keyPoints": [{"id": f"k{k}", "text": f"Key point {k}"} for k in range(1, 4)],
                    "question": {"en": "Why does this matter?", "hi": "यह क्यों ज़रूरी है?"},
                },
            }
            for n in range(4)
        ],
    }


def _fake_response(path: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    if path.startswith("/integrity/peer/"):
        return _fake_peer(path, payload or {})
    if path == "/integrity/student/analysis":
        return {"summary": "Not analysed.", "strengths": [], "toPractise": [], "aiReviewed": False}
    if path in {"/integrity/run", "/integrity/practice-run"}:
        return _fake_result()
    if path == "/integrity/tasks":
        public = [
            {
                "number": 1,
                "title": {"en": "SQL basics", "hi": "SQL की मूल बातें"},
                "instructions": {"en": "Answer the SQL questions.", "hi": "SQL प्रश्नों का उत्तर दें।"},
                "dataset": {"tables": []},
                "questions": [{"id": "q1", "type": "sql", "prompt": {"en": "Select one row.", "hi": "एक पंक्ति चुनें।"}, "starterCode": "SELECT ", "points": 20}],
            },
            {
                "number": 2,
                "title": {"en": "Messy sales", "hi": "अव्यवस्थित बिक्री"},
                "instructions": {"en": "Clean and group the sales table.", "hi": "बिक्री तालिका साफ और समूहित करें।"},
                "dataset": {"tables": [{"name": "sales", "columns": ["id", "city", "amount"], "rows": [[1, "Nashik", 450]]}]},
                "questions": [{"id": "q2", "type": "sql", "prompt": {"en": "Find total sales per city.", "hi": "हर शहर की कुल बिक्री निकालें।"}, "starterCode": "SELECT ", "points": 35}],
            },
            {
                "number": 3,
                "title": {"en": "Python cleaning", "hi": "Python डेटा सफाई"},
                "instructions": {"en": "Clean the JSON dataset.", "hi": "JSON डेटा साफ करें।"},
                "dataset": {"tables": [{"name": "rows", "columns": ["city", "amount"], "rows": [["Nashik", 450]]}]},
                "questions": [{"id": "q3", "type": "python", "prompt": {"en": "Return the city totals.", "hi": "शहर का योग लौटाएँ।"}, "starterCode": "def solve(data):\n    return []", "points": 25}],
            },
        ]
        return {
            "levels": [
                {"number": level["number"], "minutes": [10, 20, 20][index], "public": level, "private": {"hiddenTests": []}}
                for index, level in enumerate(public)
            ]
        }
    if path == "/integrity/viva":
        return {
            "questions": [{"id": "v1", "text": {"en": "Explain one answer.", "hi": "एक उत्तर समझाइए।"}, "seconds": 75, "answered": False}],
            "change": {
                "questionId": "q3",
                "instruction": {"en": "Include the new city.", "hi": "नया शहर शामिल करें।"},
                "startingCode": "",
                "type": "python",
            },
            "private": {"hiddenTests": []},
        }
    if path == "/integrity/evaluate":
        example = EXAMPLES / "internal-evaluate.json"
        if example.exists():
            return json.loads(example.read_text(encoding="utf-8"))
    if path == "/integrity/realtime-token":
        example = EXAMPLES / "internal-realtime-token.json"
        if example.exists():
            return json.loads(example.read_text(encoding="utf-8"))
    return {}


def _real_post(path: str, payload: dict[str, Any] | None, timeout: float = 10) -> dict[str, Any]:
    settings = get_settings()
    try:
        with httpx.Client(timeout=timeout) as client:
            url = f"{settings.integrity_url.rstrip('/')}{path}"
            headers = {"X-Service-Key": settings.service_key}
            response = client.get(url, headers=headers) if payload is None else client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            return response.json()
    except (httpx.HTTPError, json.JSONDecodeError) as exc:
        raise IntegrityUnavailable("Integrity service unavailable.") from exc


def integrity_post_sync(path: str, payload: dict[str, Any] | None, timeout: float = 10) -> dict[str, Any]:
    """A payload of None reads with GET."""
    if get_settings().integrity_mode == "fake":
        return _fake_response(path, payload)
    return _real_post(path, payload, timeout)


async def integrity_post(path: str, payload: dict[str, Any]) -> dict[str, Any]:
    settings = get_settings()
    if settings.integrity_mode == "fake":
        return _fake_response(path)

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                f"{settings.integrity_url.rstrip('/')}{path}",
                json=payload,
                headers={"X-Service-Key": settings.service_key},
            )
            response.raise_for_status()
            return response.json()
    except (httpx.HTTPError, json.JSONDecodeError) as exc:
        raise IntegrityUnavailable("Integrity service unavailable.") from exc
