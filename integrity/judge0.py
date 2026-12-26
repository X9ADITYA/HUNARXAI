"""The only file that runs student code.

Judge0 is used when JUDGE0_URL is set. LOCAL_RUNNER=true runs code directly on
this machine with NO sandbox: for a laptop demo only, never on a server.
"""
import base64
import subprocess
import sys
import time
from dataclasses import dataclass

import httpx

import config


class RunnerBusy(Exception):
    """The runner could not be used. The student is never marked wrong for this."""


@dataclass
class Execution:
    status: str  # ok | error | timeout
    stdout: str = ""
    stderr: str = ""


def _b64(text: str) -> str:
    return base64.b64encode(text.encode()).decode()


def _unb64(text) -> str:
    return base64.b64decode(text).decode(errors="replace") if text else ""


class Judge0:
    def __init__(self, url: str, token: str, transport=None):
        headers = {"X-Auth-Token": token} if token else {}
        self.client = httpx.Client(base_url=url.rstrip("/"), headers=headers, transport=transport)
        self._language_id = None

    def language_id(self) -> int:
        """Read from Judge0 itself, because ids differ between installs."""
        if self._language_id is None:
            response = self.client.get("/languages", timeout=2)
            response.raise_for_status()
            versions = {
                item["id"]: tuple(int(n) for n in item["name"].split("(")[1].rstrip(")").split("."))
                for item in response.json()
                if item["name"].startswith("Python (3")
            }
            if not versions:
                raise RunnerBusy("Judge0 has no Python 3")
            self._language_id = max(versions, key=versions.get)
        return self._language_id

    def execute(self, source: str, stdin: str) -> Execution:
        deadline = time.monotonic() + config.RUN_DEADLINE_SECONDS
        for delay in (0, 0.3, 0.8):  # one try and two retries
            time.sleep(delay)
            remaining = deadline - time.monotonic()
            if remaining <= 0.5:
                break
            try:
                response = self.client.post(
                    "/submissions?base64_encoded=true&wait=true",
                    json={
                        "source_code": _b64(source),
                        "stdin": _b64(stdin),
                        "language_id": self.language_id(),
                        "cpu_time_limit": config.CPU_SECONDS,
                        "wall_time_limit": config.WALL_SECONDS,
                        "memory_limit": config.MEMORY_KB,
                        "max_file_size": config.OUTPUT_KB,
                        "enable_network": False,
                    },
                    timeout=remaining,
                )
                response.raise_for_status()
                body = response.json()
                status = body["status"]["id"]
            except (httpx.HTTPError, ValueError, KeyError, TypeError):
                continue
            # 1 queued, 2 processing, 13 internal error, 14 exec format error
            if status in (1, 2, 13, 14):
                continue
            stdout = _unb64(body.get("stdout"))
            stderr = _unb64(body.get("stderr")) or _unb64(body.get("compile_output"))
            if status == 5:
                return Execution("timeout", stdout, "Time limit exceeded")
            if status == 3:
                return Execution("ok", stdout, stderr)
            return Execution("error", stdout, stderr or body["status"].get("description", ""))
        raise RunnerBusy("Judge0 is slow or unavailable")

    def healthy(self) -> bool:
        try:
            probe = self.execute("import sqlite3; print('ok')", "")
        except (RunnerBusy, httpx.HTTPError):
            return False
        return probe.stdout.strip() == "ok"


class LocalRunner:
    """NOT a sandbox."""

    def execute(self, source: str, stdin: str) -> Execution:
        try:
            done = subprocess.run(
                [sys.executable, "-I", "-c", source],
                input=stdin.encode(),
                capture_output=True,
                timeout=config.WALL_SECONDS,
            )
        except subprocess.TimeoutExpired:
            return Execution("timeout", stderr="Time limit exceeded")
        stdout = done.stdout[: config.OUTPUT_KB * 1024].decode(errors="replace")
        stderr = done.stderr[:4096].decode(errors="replace")
        return Execution("ok" if done.returncode == 0 else "error", stdout, stderr)

    def healthy(self) -> bool:
        return True


class Unavailable:
    def execute(self, source: str, stdin: str) -> Execution:
        raise RunnerBusy("No code runner is configured")

    def healthy(self) -> bool:
        return False


_runner = None


def get_runner():
    global _runner
    if _runner is None:
        if config.env("JUDGE0_URL"):
            _runner = Judge0(config.env("JUDGE0_URL"), config.env("JUDGE0_TOKEN"))
        elif config.env("LOCAL_RUNNER").lower() == "true":
            _runner = LocalRunner()
        else:
            _runner = Unavailable()
    return _runner
