import base64

import httpx
import pytest

import hearing
import judge0
import review

AUDIO = base64.b64encode(b"RIFFxxxx").decode()


def reply(status, body):
    return lambda *a, **k: httpx.Response(status, json=body, request=httpx.Request("POST", hearing.SARVAM_URL))


def test_sarvam_is_used_when_there_is_a_key(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "k")
    monkeypatch.setattr(httpx, "post", reply(200, {"transcript": "my voice is clear"}))
    assert hearing.transcribe(AUDIO, "en") == {"text": "my voice is clear", "source": "sarvam"}


def test_gemini_takes_over_when_sarvam_has_no_credit(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "k")
    monkeypatch.setattr(httpx, "post", reply(402, {}))
    monkeypatch.setattr(review, "_ask", lambda *a, **k: {"text": "hello"})
    assert hearing.transcribe(AUDIO, "en")["source"] == "gemini"


def test_no_service_is_an_error_not_an_empty_answer(monkeypatch):
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    monkeypatch.setattr(review, "_ask", lambda *a, **k: {})
    with pytest.raises(judge0.RunnerBusy):
        hearing.transcribe(AUDIO, "en")
