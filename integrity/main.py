import secrets
import time

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel

import config
import judge0
import runner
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
        "ai": "ok" if config.env("AI_API_KEY") else "unknown",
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
