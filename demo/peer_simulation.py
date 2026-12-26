"""Plays a whole quick peer teaching session with made-up students, over real HTTP.

    .venv/Scripts/python demo/peer_simulation.py            # no AI calls
    .venv/Scripts/python demo/peer_simulation.py --ai       # real Gemini questions and reports
    .venv/Scripts/python demo/peer_simulation.py --students 2

Starts its own services on ports 8200 and 8201 with its own database
(hunarx_peer_demo), so nothing already running is touched. Takes about 8 minutes.
Speech recognition is replaced: the "audio" is the text a student would have said.
student-a and student-b explain well; the others hardly explain anything.
"""
import argparse
import base64
import json
import os
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import psycopg

ROOT = Path(__file__).resolve().parents[1]
SERVER = "postgresql://postgres:postgres@localhost:5432/"
DATABASE = "hunarx_peer_demo"
API = "http://127.0.0.1:8200"
WEAK = "Umm, I am not sure about this one, it is just some code and it works somehow."


def integrity_app():
    """The real integrity service, except that audio is text."""
    sys.path.insert(0, str(ROOT / "integrity"))
    import hearing
    import main

    def transcribe(audio, *_args, **_kwargs):
        return {"text": base64.b64decode(audio).decode(), "source": "simulation"}

    hearing.transcribe = transcribe
    return main.app


def start_services(ai: bool, uploads: str) -> list:
    with psycopg.connect(SERVER + "postgres", autocommit=True) as db:
        if not db.execute("select 1 from pg_database where datname = %s", (DATABASE,)).fetchone():
            db.execute(f"create database {DATABASE}")
    env = {**os.environ, "DATABASE_URL": SERVER + DATABASE, "INTEGRITY_MODE": "real", "UPLOAD_DIR": uploads,
           "INTEGRITY_URL": "http://127.0.0.1:8201", "SERVICE_KEY": "simulation", "WORKER_MODE": "off",
           "PYTHONIOENCODING": "utf-8"}
    if not ai:
        env.update(GEMINI_API_KEY="", AI_API_KEY="", SARVAM_API_KEY="")
    for args in (["-m", "alembic", "upgrade", "head"], ["scripts/seed_demo.py"]):
        subprocess.run([sys.executable, *args], cwd=ROOT / "backend", env=env, check=True)
    uvicorn = [sys.executable, "-m", "uvicorn", "--log-level", "warning"]
    services = [
        subprocess.Popen([*uvicorn, "--factory", "peer_simulation:integrity_app", "--port", "8201"], cwd=ROOT / "demo", env=env),
        subprocess.Popen([*uvicorn, "app.main:app", "--port", "8200"], cwd=ROOT / "backend", env=env),
    ]
    for url in ("http://127.0.0.1:8201/health", API + "/health"):
        for _ in range(60):
            try:
                httpx.get(url, timeout=5)
                break
            except httpx.HTTPError:
                time.sleep(1)
        else:
            raise SystemExit(f"{url} did not start")
    return services


def parse(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))  # Python 3.10 does not read "Z"


def login(user: str) -> httpx.Client:
    client = httpx.Client(base_url=API, timeout=30)
    token = client.post("/api/auth/demo-login", json={"userId": user}).raise_for_status().json()["token"]
    client.headers["Authorization"] = "Bearer " + token
    return client


def key_points(session_id: str) -> dict:
    """Challenge title to its hidden key points, straight from the database."""
    with psycopg.connect(SERVER + DATABASE) as db:
        rows = db.execute("select challenges from app.peer_groups where session_id = %s", (session_id,)).fetchall()
    return {c["public"]["title"]["en"]: " ".join(p["text"] for p in c["private"]["keyPoints"]) for (group,) in rows for c in group}


def play(user: str, session_id: str) -> dict:
    client, root = login(user), f"/api/peer/sessions/{session_id}"
    seen: dict = {"user": user, "phases": [], "signals": [], "questions": [], "taught": []}
    after, last, know = 0, None, {}
    while True:
        room = client.post(root + "/room", json={"after": after}).raise_for_status().json()
        for signal in room["signals"]:
            after = max(after, int(signal["id"]))
            seen["signals"].append(signal["data"])
        if room["status"] in ("finished", "not_matched"):
            seen["end"] = room["status"]
            return seen
        phase = room["phase"]
        if room["status"] == "live" and phase["index"] != last:
            last, kind = phase["index"], phase["kind"]
            know = know or key_points(session_id)
            title = room["card"]["title"]["en"]
            seen["me"], good = room["me"], user in ("student-a", "student-b")
            seen["phases"].append((phase["round"], kind, phase["youTeach"], title, room["partner"]["slot"]))
            if kind == "prepare":
                client.post(root + "/signals", json={"kind": "hello", "data": f"{user} round {phase['round']}"}).raise_for_status()
                continue
            if room["question"]:
                seen["questions"].append((kind, room["question"]["en"]))
            if kind == "teach" and not phase["youTeach"]:
                said = "Okay."
            elif kind == "doubts" and not phase["youTeach"]:
                said = "What would happen if the input was empty, and why does it behave like that?" if good else "Okay, no doubts."
            else:
                said = know[title] if good else WEAK
            if kind == "teach" and phase["youTeach"]:
                seen["taught"].append(title)
            if kind == "explain" or kind == "teach" and phase["youTeach"]:
                time.sleep((parse(phase["endsAt"]) - parse(phase["startsAt"])).total_seconds() * 0.6)
            for _ in range(2):  # the second upload is a retry and must change nothing
                client.put(f"{root}/audio/{phase['index']}/0", content=said.encode(), headers={"Content-Type": "audio/webm"}).raise_for_status()
            client.put(f"{root}/video/{phase['index']}/0", content=b"made-up video", headers={"Content-Type": "video/webm"}).raise_for_status()
        time.sleep(1.5)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--ai", action="store_true")
    parser.add_argument("--students", type=int, default=4, choices=(2, 3, 4))
    options = parser.parse_args()
    users = ["student-a", "student-b", "student-c", "student-d"][: options.students]
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as uploads:
        services = start_services(options.ai, uploads)
        try:
            reviewer = login("reviewer-1")
            starts = datetime.now(timezone.utc) + timedelta(seconds=70 if options.ai else 10)
            session = reviewer.post("/api/peer/sessions", json={"track": "data", "startsAt": starts.isoformat(), "pace": "quick"}).raise_for_status().json()
            for user in users:
                login(user).post(f"/api/peer/sessions/{session['id']}/join", json={"consent": True, "lang": "en"}).raise_for_status()
            with ThreadPoolExecutor(len(users)) as pool:
                played = list(pool.map(lambda user: play(user, session["id"]), users))
            for _ in range(60):
                result = reviewer.get(f"/api/peer/sessions/{session['id']}/reports").raise_for_status().json()
                if all(s["status"] in ("ready", "none") for s in result["students"]):
                    break
                time.sleep(5)
            print(json.dumps({"played": played, "reports": result}, indent=1, ensure_ascii=False))
        finally:
            for service in services:
                service.terminate()
                service.wait()


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
