"""Writes down recorded speech. Sarvam first, Gemini if that is not available.

`mixed` is for longer pieces of free talk (up to 25 seconds): the language is detected,
and English words stay in English letters inside Hindi. Sarvam takes 30 seconds at most.
"""
import base64
import binascii

import httpx

import config
import judge0
import review

SARVAM_URL = "https://api.sarvam.ai/speech-to-text"
SARVAM_MODEL = "saaras:v4"


def _sarvam(audio: bytes, lang: str, mime_type: str, mixed: bool) -> str | None:
    key = config.env("SARVAM_API_KEY")
    if not key:
        return None
    language = {"language_code": "unknown", "mode": "codemix"} if mixed else {
        "language_code": "hi-IN" if lang == "hi" else "en-IN"}
    try:
        reply = httpx.post(
            SARVAM_URL,
            headers={"api-subscription-key": key},
            files={"file": ("speech." + mime_type.split("/")[-1], audio, mime_type)},
            data={"model": SARVAM_MODEL, **language},
            timeout=10 if mixed else 4,
        )
        reply.raise_for_status()
        return str(reply.json()["transcript"] or "")
    except (httpx.HTTPError, ValueError, KeyError) as error:
        # 402 means the credits are used up, 403 a wrong key.
        print("Sarvam request failed:", type(error).__name__,
              getattr(getattr(error, "response", None), "status_code", ""))
        return None


def transcribe(audio_base64: str, lang: str, mime_type: str = "audio/wav", mixed: bool = False) -> dict:
    mime_type = mime_type.split(";")[0].strip().lower()  # both services want it without "codecs=opus"
    limit = 2000 if mixed else 500
    try:
        audio = base64.b64decode(audio_base64, validate=True)
    except binascii.Error:
        return {"text": "", "source": "none"}
    if mixed and not audio:
        return {"text": "", "source": "none"}
    text = _sarvam(audio, lang, mime_type, mixed)
    if text is not None:
        return {"text": text[:limit], "source": "sarvam"}
    script = " Use Devanagari script." if lang == "hi" else ""
    if mixed:
        script = " Write Hindi words in Devanagari and English words in English letters. Do not translate or correct."
    reply = review._ask([
        {"inlineData": {"mimeType": mime_type, "data": audio_base64}},
        {"text": "Write down exactly what is said. If nobody speaks, use an empty text." + script +
                 ' Reply as JSON: {"text": "..."}'},
    ], review.QUICK if mixed else review.QUICK[:1], timeout=9 if mixed or not config.env("SARVAM_API_KEY") else 5)
    if "text" not in reply:
        raise judge0.RunnerBusy("Speech recognition is unavailable")
    return {"text": str(reply["text"] or "")[:limit], "source": "gemini"}
