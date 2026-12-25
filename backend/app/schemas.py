from pydantic import BaseModel, ConfigDict, Field, model_validator
from datetime import datetime
from typing import Any, Literal
from uuid import UUID


def camel_model() -> ConfigDict:
    return ConfigDict(populate_by_name=True)


class DemoLoginRequest(BaseModel):
    model_config = camel_model()
    userId: str


class PracticeRunRequest(BaseModel):
    model_config = camel_model()
    code: str = Field(max_length=20000)


class AttemptCreateRequest(BaseModel):
    model_config = camel_model()
    roleId: str
    lang: str = Field(pattern="^(hi|en)$")
    consent: bool


class DraftRequest(BaseModel):
    model_config = camel_model()
    questionId: str
    value: str = Field(max_length=20000)
    revision: int = Field(ge=0)


class RunRequest(BaseModel):
    model_config = camel_model()
    questionId: str
    code: str = Field(max_length=20000)


class LevelSubmitRequest(BaseModel):
    model_config = camel_model()
    clientId: UUID
    answers: dict[str, str]


class VivaAnswerRequest(BaseModel):
    model_config = camel_model()
    clientId: UUID
    questionId: str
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
        return self


class EventBatchRequest(BaseModel):
    model_config = camel_model()
    events: list[EventInput] = Field(max_length=50)


class ApplyRequest(BaseModel):
    model_config = camel_model()
    attemptId: str


class InviteRequest(BaseModel):
    model_config = camel_model()
    candidateCode: str


class InviteRespondRequest(BaseModel):
    model_config = camel_model()
    decision: Literal["accept", "decline"]


class OutcomeRequest(BaseModel):
    model_config = camel_model()
    outcome: Literal["interviewed", "not_interviewed"]
    reason: str = ""


class ReviewDecisionRequest(BaseModel):
    model_config = camel_model()
    decision: Literal["clear", "retest", "reject"]
    reason: str = Field(min_length=20)

    @model_validator(mode="after")
    def validate_reason(self):
        if len(self.reason.strip()) < 20:
            raise ValueError("Decision reason must contain at least 20 characters.")
        return self
