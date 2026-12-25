"""Writes down one short recorded sentence. Sarvam first, Gemini if that is not available."""
import base64
import binascii

import httpx

import config
import judge0
import review

SARVAM_URL = "https://api.sarvam.ai/speech-to-text"
SARVAM_MODEL = "saaras:v4"


def _sarvam(wav: bytes, lang: str) -> str | None:
    key = config.env("SARVAM_API_KEY")
    if not key:
        return None
    try:
        reply = httpx.post(
            SARVAM_URL,
            headers={"api-subscription-key": key},
            files={"file": ("speech.wav", wav, "audio/wav")},
            data={"model": SARVAM_MODEL, "language_code": "hi-IN" if lang == "hi" else "en-IN"},
            timeout=4,
        )
        reply.raise_for_status()
        return str(reply.json()["transcript"])
    except (httpx.HTTPError, ValueError, KeyError) as error:
        # 402 means the credits are used up, 403 a wrong key.
        print("Sarvam request failed:", type(error).__name__,
              getattr(getattr(error, "response", None), "status_code", ""))
        return None


def transcribe(audio_base64: str, lang: str) -> dict:
    try:
        wav = base64.b64decode(audio_base64, validate=True)
    except binascii.Error:
        return {"text": "", "source": "none"}
    text = _sarvam(wav, lang)
    if text is not None:
        return {"text": text[:500], "source": "sarvam"}
    script = " Use Devanagari script." if lang == "hi" else ""
    reply = review._ask([
        {"inlineData": {"mimeType": "audio/wav", "data": audio_base64}},
        {"text": "Write down exactly what is said. If nobody speaks, use an empty text." + script +
                 ' Reply as JSON: {"text": "..."}'},
    ], review.QUICK[:1], timeout=5 if config.env("SARVAM_API_KEY") else 9)
    if "text" not in reply:
        raise judge0.RunnerBusy("Speech recognition is unavailable")
    return {"text": str(reply["text"])[:500], "source": "gemini"}
