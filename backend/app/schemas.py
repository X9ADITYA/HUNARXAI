from pydantic import BaseModel, ConfigDict, Field, model_validator
from datetime import datetime
from typing import Any, Literal
from uuid import UUID


def camel_model() -> ConfigDict:
    return ConfigDict(populate_by_name=True)


class DemoLoginRequest(BaseModel):
    model_config = camel_model()
    userId: str = Field(min_length=1, max_length=100)


class AdminCodeRequest(BaseModel):
    model_config = camel_model()
    code: str = Field(min_length=1, max_length=100)


class FirebaseLoginRequest(BaseModel):
    model_config = camel_model()
    idToken: str = Field(min_length=1, max_length=4096)
    accountType: Literal["student", "employer"]


class PracticeRunRequest(BaseModel):
    model_config = camel_model()
    code: str = Field(max_length=20000)


class AttemptCreateRequest(BaseModel):
    model_config = camel_model()
    roleId: str = Field(min_length=1, max_length=100)
    lang: str = Field(pattern="^(hi|en)$")
    consent: bool


class DraftRequest(BaseModel):
    model_config = camel_model()
    questionId: str = Field(min_length=1, max_length=100)
    value: str = Field(max_length=20000)
    revision: int = Field(ge=0)


class RunRequest(BaseModel):
    model_config = camel_model()
    questionId: str = Field(min_length=1, max_length=100)
    code: str = Field(max_length=20000)


class LevelSubmitRequest(BaseModel):
    model_config = camel_model()
    clientId: UUID
    answers: dict[str, str] = Field(max_length=10)

    @model_validator(mode="after")
    def validate_answers(self):
        if any(
            not question_id or len(question_id) > 100 or len(value) > 20000
            for question_id, value in self.answers.items()
        ):
            raise ValueError("Answers exceed the allowed size.")
        return self


class VivaAnswerRequest(BaseModel):
    model_config = camel_model()
    clientId: UUID
    questionId: str = Field(min_length=1, max_length=100)
    text: str = Field(max_length=20000)
    mode: Literal["text", "voice"]


class VivaChangeRequest(BaseModel):
    model_config = camel_model()
    clientId: UUID
    code: str = Field(max_length=20000)


class VivaRunRequest(BaseModel):
    model_config = camel_model()
    code: str = Field(max_length=20000)


class EventInput(BaseModel):
    model_config = camel_model()
    clientId: UUID
    type: Literal[
        "tab_hidden",
        "paste_blocked",
        "edit_burst",
        "camera_on",
        "camera_off",
        "no_face",
        "multiple_faces",
        "offline",
    ]
    at: datetime
    level: int = Field(ge=1, le=3, strict=True)
    details: dict[str, Any]

    @model_validator(mode="after")
    def validate_event(self):
        if self.at.tzinfo is None or self.at.utcoffset() is None:
            raise ValueError("Event time must include a timezone.")
        expected = {
            "tab_hidden": {"seconds": int},
            "paste_blocked": {"length": int},
            "edit_burst": {"added": int, "seconds": int},
            "camera_on": {"reason": str},
            "camera_off": {"reason": str},
            "no_face": {"seconds": int},
            "multiple_faces": {"seconds": int},
            "offline": {"seconds": int},
        }[self.type]
        if set(self.details) != set(expected) or any(
            type(self.details[key]) is not value_type for key, value_type in expected.items()
        ):
            raise ValueError("Event details do not match the event type.")
        if any(
            self.details[key] < 0
            for key, value_type in expected.items()
            if value_type is int
        ):
            raise ValueError("Event detail values must not be negative.")
        if any(
            len(self.details[key]) > 200
            for key, value_type in expected.items()
            if value_type is str
        ):
            raise ValueError("Event detail text is too long.")
        return self


class EventBatchRequest(BaseModel):
    model_config = camel_model()
    events: list[EventInput] = Field(max_length=50)


class ApplyRequest(BaseModel):
    model_config = camel_model()
    attemptId: str = Field(min_length=1, max_length=100)


class InviteRequest(BaseModel):
    model_config = camel_model()
    candidateCode: str = Field(min_length=1, max_length=20)


class InviteRespondRequest(BaseModel):
    model_config = camel_model()
    decision: Literal["accept", "decline"]


class OutcomeRequest(BaseModel):
    model_config = camel_model()
    outcome: Literal["interviewed", "not_interviewed"]
    reason: str = Field(default="", max_length=1000)


class ReviewDecisionRequest(BaseModel):
    model_config = camel_model()
    decision: Literal["clear", "retest", "reject"]
    reason: str = Field(min_length=20, max_length=2000)

    @model_validator(mode="after")
    def validate_reason(self):
        if len(self.reason.strip()) < 20:
            raise ValueError("Decision reason must contain at least 20 characters.")
        return self
