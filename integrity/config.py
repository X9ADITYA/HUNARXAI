"""Settings and limits for the integrity service. All limits live here."""
import os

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
