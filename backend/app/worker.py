import asyncio
import logging
import sys

from sqlalchemy import select

from app.clock import utc_now
from app.config import get_settings
from app.db import SessionLocal
from app.models import TasksQueue
from app.task_queue import process_one_task

logger = logging.getLogger(__name__)


async def run_worker() -> None:
    while True:
        try:
            await asyncio.to_thread(process_one_task)
        except Exception:
            logger.error("Background queue poll failed.")
        await asyncio.sleep(get_settings().worker_poll_seconds)


def list_stuck() -> None:
    with SessionLocal() as db:
        tasks = db.scalars(
            select(TasksQueue).where(TasksQueue.status == "stuck").order_by(TasksQueue.available_at)
        ).all()
        for task in tasks:
            print(f"{task.id}\t{task.type}\t{task.attempts}\t{task.last_error or ''}")


def restart_stuck(task_id: str) -> None:
    with SessionLocal.begin() as db:
        task = db.scalar(
            select(TasksQueue).where(TasksQueue.id == task_id, TasksQueue.status == "stuck").with_for_update()
        )
        if task is None:
            raise SystemExit("No stuck task with that id.")
        task.status = "queued"
        task.attempts = 0
        task.available_at = utc_now()
        task.locked_at = None
        task.last_error = None


def main() -> None:
    if len(sys.argv) == 2 and sys.argv[1] == "list-stuck":
        list_stuck()
    elif len(sys.argv) == 3 and sys.argv[1] == "restart-stuck":
        restart_stuck(sys.argv[2])
    elif len(sys.argv) == 1:
        if get_settings().worker_mode != "separate":
            raise SystemExit("Set WORKER_MODE=separate to run a separate worker.")
        asyncio.run(run_worker())
    else:
        raise SystemExit("Usage: python -m app.worker [list-stuck | restart-stuck TASK_ID]")


if __name__ == "__main__":
    main()
