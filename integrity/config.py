"""Settings and limits for the integrity service. All limits live here."""
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

# One settings file for the whole project, at the repository root. Real environment
# variables win over it. Tests ignore it, so their results do not depend on your keys.
if "pytest" not in sys.modules:
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")

GEMINI_OPENAI_URL = "https://generativelanguage.googleapis.com/v1beta/openai/"

# Sandbox limits for one question (all of its tests run in one submission).
CPU_SECONDS = 3
WALL_SECONDS = 5
MEMORY_KB = 128_000
OUTPUT_KB = 256
MAX_CODE_CHARS = 20_000
MAX_RESULT_ROWS = 500

# The backend gives up after 10 seconds, so every reply must be faster than that.
RUN_DEADLINE_SECONDS = 8.0
AI_TIMEOUT_SECONDS = 6.0


def env(name: str) -> str:
    return os.environ.get(name, "").strip()


def ai_settings() -> tuple[str, str, str]:
    """(key, model, base URL). With only GEMINI_API_KEY set, Gemini is used."""
    key, url = env("AI_API_KEY"), env("AI_BASE_URL")
    if not key and env("GEMINI_API_KEY"):
        key, url = env("GEMINI_API_KEY"), url or GEMINI_OPENAI_URL
    return key, env("AI_MODEL"), url
