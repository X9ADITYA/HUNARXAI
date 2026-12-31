import secrets
import time
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

import analysis
import config
import hearing
import judge0
import live
import livetest
import oral
import peer
import review
import runner
import scoring
import tasks
import teach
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


class OralRequest(BaseModel):
    step: dict
    private: dict
    audio: str
    lang: str = "en"


@app.post("/integrity/live/oral", dependencies=[Depends(require_key)])
def live_oral(request: OralRequest):
    return oral.answer(request.step, request.private, request.audio, request.lang)


@app.post("/integrity/live/check", dependencies=[Depends(require_key)])
def live_check(request: LiveCheckRequest):
    return {"passed": livetest.check(request.private, request.stepId, request.answer)}


class PeerChallengesRequest(BaseModel):
    track: Literal["web", "python", "data"]
    seed: str
    ai: bool


class PeerTranscribeRequest(BaseModel):
    audio: str
    mimeType: str
    lang: str


class PeerKeyPoint(BaseModel):
    id: str
    text: str


class PeerPrivate(BaseModel):
    keyPoints: list[PeerKeyPoint]
    question: dict[str, str]


class PeerChallenge(BaseModel):
    public: dict
    private: PeerPrivate


class PeerQuestionRequest(BaseModel):
    kind: Literal["teach", "explain"]
    challenge: PeerChallenge
    transcript: str


class PeerPart(BaseModel):
    kind: Literal["teach", "answer_doubts", "ask", "explain", "answer"]
    round: Literal[1, 2]
    topic: int = Field(ge=0, le=3)
    question: str | dict | None = None
    text: str | None = ""


class PeerStudent(BaseModel):
    slot: int
    parts: list[PeerPart]


class PeerReportRequest(BaseModel):
    challenges: list[PeerChallenge] = Field(min_length=4, max_length=4)
    students: list[PeerStudent]


@app.post("/integrity/peer/challenges", dependencies=[Depends(require_key)])
def peer_challenges(request: PeerChallengesRequest):
    return peer.challenges(request.track, request.seed, request.ai)


@app.post("/integrity/peer/transcribe", dependencies=[Depends(require_key)])
def peer_transcribe(request: PeerTranscribeRequest):
    return hearing.transcribe(request.audio, request.lang, request.mimeType, mixed=True)


@app.post("/integrity/peer/question", dependencies=[Depends(require_key)])
def peer_question(request: PeerQuestionRequest):
    return peer.question(request.kind, request.challenge.model_dump(), request.transcript)


@app.post("/integrity/peer/report", dependencies=[Depends(require_key)])
def peer_report(request: PeerReportRequest):
    data = request.model_dump()
    return peer.report(data["challenges"], data["students"])


class AnalysisRequest(BaseModel):
    tests: list[dict] = Field(max_length=50)
    discussions: list[dict] = Field(max_length=20)


@app.post("/integrity/student/analysis", dependencies=[Depends(require_key)])
def student_analysis(request: AnalysisRequest):
    return analysis.analyse(request.tests, request.discussions)


class TeachDoubtRequest(BaseModel):
    lang: str = "en"
    topic: str | dict
    stepTitle: str
    code: str = ""
    notes: str = ""
    output: str = ""
    audioBase64: str = ""
    audioType: str = ""
    actions: str = ""


class TeachHearRequest(BaseModel):
    lang: str = "en"
    audioBase64: str = ""
    audioType: str = ""


class TeachReportRequest(BaseModel):
    lang: str = "en"
    topic: str | dict
    steps: list[dict] = Field(max_length=3)
    videoBase64: str = ""
    videoType: str = ""


@app.post("/integrity/teach/doubt", dependencies=[Depends(require_key)])
def teach_doubt(request: TeachDoubtRequest):
    return teach.doubt(request.lang, request.topic, request.stepTitle, request.code, request.notes,
                       request.output, request.audioBase64, request.audioType, request.actions)


@app.post("/integrity/teach/hear", dependencies=[Depends(require_key)])
def teach_hear(request: TeachHearRequest):
    return teach.hear(request.lang, request.audioBase64, request.audioType)


@app.post("/integrity/teach/report", dependencies=[Depends(require_key)])
def teach_report(request: TeachReportRequest):
    return teach.report(request.lang, request.topic, request.steps, request.videoBase64, request.videoType)


@app.post("/integrity/live-token", dependencies=[Depends(require_key)])
def live_token(request: LiveTokenRequest):
    """A one-use token for voice help in the live code test."""
    return live.mint(request.attempt)


@app.post("/integrity/realtime-token", dependencies=[Depends(require_key)])
def realtime_token():
    # Voice is not built yet. 503 makes the frontend fall back to text.
    raise judge0.RunnerBusy("Voice is not configured")
