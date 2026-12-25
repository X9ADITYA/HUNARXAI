import secrets
import time

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel

import config
import hearing
import judge0
import live
import livetest
import review
import runner
import scoring
import tasks
import viva
from practice import PRACTICE

app = FastAPI(title="Proof Over Pedigree Integrity", version="1.0.0")


def require_key(x_service_key: str = Header(default="")):
    expected = config.env("SERVICE_KEY")
    if not expected or not secrets.compare_digest(x_service_key.encode(), expected.encode()):
        raise HTTPException(status_code=401, detail="Bad service key")


@app.exception_handler(judge0.RunnerBusy)
def runner_busy(request, exc):
    # The backend turns any non-2xx reply into RUNNER_BUSY and tries again later.
    return JSONResponse(status_code=503, content={"detail": "RUNNER_BUSY"})


_probe = {"at": 0.0, "value": "unknown"}


def _runner_status() -> str:
    if not (config.env("JUDGE0_URL") or config.env("LOCAL_RUNNER")):
        return "unknown"
    if time.monotonic() - _probe["at"] > 60:
        _probe.update(at=time.monotonic(), value="ok" if judge0.get_runner().healthy() else "unavailable")
    return _probe["value"]


@app.get("/health")
def health():
    return {
        "status": "ok",
        "judge0": _runner_status(),
        "ai": "ok" if config.ai_settings()[0] else "unknown",
    }


class RunRequest(BaseModel):
    kind: str
    questionId: str
    private: dict
    code: str


class PracticeRequest(BaseModel):
    practiceId: str
    code: str


@app.post("/integrity/run", dependencies=[Depends(require_key)])
def run(request: RunRequest):
    if request.kind == "change":
        # One change task per viva, so its id does not matter.
        question = request.private.get("change")
    else:
        question = request.private.get("questions", {}).get(request.questionId)
    if question is None:
        raise HTTPException(status_code=404, detail="Unknown question")
    return runner.run_tests(question, request.code, "sample")


@app.post("/integrity/practice-run", dependencies=[Depends(require_key)])
def practice_run(request: PracticeRequest):
    question = PRACTICE.get(request.practiceId)
    if question is None:
        raise HTTPException(status_code=404, detail="Unknown practice task")
    return runner.run_tests(question, request.code, "sample")


class TasksRequest(BaseModel):
    roleId: str
    seed: str
    attemptNumber: int


@app.post("/integrity/tasks", dependencies=[Depends(require_key)])
def make_tasks(request: TasksRequest):
    if request.roleId != "data-analyst":
        raise HTTPException(status_code=404, detail="Unknown role")
    return {"levels": tasks.generate(request.seed, request.attemptNumber)}


class VivaRequest(BaseModel):
    levels: list
    answers: dict


class EvaluateRequest(BaseModel):
    levels: list
    answers: dict
    viva: dict
    events: list
    timings: list


@app.post("/integrity/viva", dependencies=[Depends(require_key)])
def make_viva(request: VivaRequest):
    return viva.prepare(request.levels, request.answers)


@app.post("/integrity/evaluate", dependencies=[Depends(require_key)])
def evaluate(request: EvaluateRequest):
    return scoring.evaluate(request.levels, request.answers, request.viva, request.events, request.timings)


class LiveStepsRequest(BaseModel):
    seed: str
    testId: str = "python-1"


class LiveReviewRequest(BaseModel):
    events: list
    video: str = ""
    mimeType: str = "video/webm"


class LiveTokenRequest(BaseModel):
    attempt: int = 0


class HearRequest(BaseModel):
    audio: str
    lang: str = "en"


class SuggestRequest(BaseModel):
    title: str
    description: str


class LiveCheckRequest(BaseModel):
    private: dict
    stepId: str
    answer: dict


@app.post("/integrity/live/steps", dependencies=[Depends(require_key)])
def live_steps(request: LiveStepsRequest):
    if request.testId not in livetest.TESTS:
        raise HTTPException(status_code=404, detail="Unknown test")
    return livetest.generate(request.seed, request.testId)


@app.get("/integrity/live/catalog", dependencies=[Depends(require_key)])
def live_catalog():
    return {"tests": livetest.catalog(), "passMark": livetest.PASS_MARK}


@app.post("/integrity/live/review", dependencies=[Depends(require_key)])
def live_review(request: LiveReviewRequest):
    return review.review(request.events, request.video, request.mimeType)


@app.post("/integrity/live/hear", dependencies=[Depends(require_key)])
def live_hear(request: HearRequest):
    return hearing.transcribe(request.audio, request.lang)


@app.post("/integrity/live/suggest", dependencies=[Depends(require_key)])
def live_suggest(request: SuggestRequest):
    return review.suggest(request.title, request.description, livetest.catalog())


@app.post("/integrity/live/check", dependencies=[Depends(require_key)])
def live_check(request: LiveCheckRequest):
    return {"passed": livetest.check(request.private, request.stepId, request.answer)}


@app.post("/integrity/live-token", dependencies=[Depends(require_key)])
def live_token(request: LiveTokenRequest):
    """A one-use token for voice help in the live code test."""
    return live.mint(request.attempt)


@app.post("/integrity/realtime-token", dependencies=[Depends(require_key)])
def realtime_token():
    # Voice is not built yet. 503 makes the frontend fall back to text.
    raise judge0.RunnerBusy("Voice is not configured")
