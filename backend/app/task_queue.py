from datetime import timedelta
from typing import Any

from sqlalchemy import or_, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.clock import utc_now
from app.config import get_settings
from app.db import SessionLocal
from app.models import Attempt, Invite, TasksQueue, WorkerHeartbeat


def enqueue_task(db: Session, task_type: str, payload: dict[str, Any], task_id: str) -> None:
    db.execute(
        pg_insert(TasksQueue)
        .values(
            id=task_id,
            type=task_type,
            payload=payload,
            status="queued",
            attempts=0,
            available_at=utc_now(),
        )
        .on_conflict_do_nothing(index_elements=[TasksQueue.id])
    )


def enqueue_due_tasks() -> None:
    db = SessionLocal()
    try:
        now = utc_now()
        expired = db.scalars(
            select(Attempt).where(
                Attempt.status == "in_progress",
                Attempt.current_level.is_not(None),
                Attempt.ends_at < now - timedelta(seconds=30),
            )
        ).all()
        for attempt in expired:
            enqueue_task(
                db,
                "close_expired",
                {"attemptId": attempt.id},
                f"close-expired-{attempt.id}-{attempt.current_level}",
            )

        timed_out = db.scalars(
            select(Attempt).where(Attempt.status == "viva", Attempt.ends_at <= now)
        ).all()
        for attempt in timed_out:
            enqueue_task(db, "evaluate", {"attemptId": attempt.id}, f"evaluate-{attempt.id}")

        minute = now.strftime("%Y%m%d%H%M")
        enqueue_task(db, "expire_invites", {}, f"expire-invites-{minute}")
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def record_worker_heartbeat() -> None:
    db = SessionLocal()
    try:
        db.execute(
            pg_insert(WorkerHeartbeat)
            .values(id="queue", last_seen_at=utc_now())
            .on_conflict_do_update(
                index_elements=[WorkerHeartbeat.id],
                set_={"last_seen_at": utc_now()},
            )
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def claim_task() -> TasksQueue | None:
    settings = get_settings()
    db = SessionLocal()
    try:
        now = utc_now()
        expired_lease = TasksQueue.locked_at <= now - timedelta(seconds=settings.worker_lease_seconds)
        db.execute(
            update(TasksQueue)
            .where(
                TasksQueue.status == "running",
                expired_lease,
                TasksQueue.attempts >= 8,
            )
            .values(status="stuck", locked_at=None, last_error="WorkerLeaseExpired")
        )
        task = db.scalar(
            select(TasksQueue)
            .where(
                or_(
                    (TasksQueue.status == "queued") & (TasksQueue.available_at <= now),
                    (TasksQueue.status == "running") & expired_lease & (TasksQueue.attempts < 8),
                )
            )
            .order_by(TasksQueue.available_at, TasksQueue.id)
            .with_for_update(skip_locked=True)
            .limit(1)
        )
        if task is None:
            db.commit()
            return None
        task.status = "running"
        task.attempts += 1
        task.locked_at = now
        task.last_error = None
        db.commit()
        db.refresh(task)
        db.expunge(task)
        return task
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def finish_task(task_id: str) -> None:
    db = SessionLocal()
    try:
        task = db.get(TasksQueue, task_id)
        if task is not None:
            task.status = "completed"
            task.locked_at = None
            task.last_error = None
            db.commit()
    finally:
        db.close()


def fail_task(task_id: str, attempts: int, error_name: str) -> None:
    db = SessionLocal()
    try:
        task = db.get(TasksQueue, task_id)
        if task is None:
            return
        task.locked_at = None
        task.last_error = error_name[:100]
        if attempts >= 8:
            task.status = "stuck"
        else:
            task.status = "queued"
            task.available_at = utc_now() + timedelta(seconds=min(2 ** (attempts - 1), 300))
        db.commit()
    finally:
        db.close()


def process_one_task() -> bool:
    record_worker_heartbeat()
    enqueue_due_tasks()
    task = claim_task()
    if task is None:
        return False

    try:
        if task.type == "create_viva":
            from app.main import create_viva_task

            create_viva_task(task.payload["attemptId"])
        elif task.type == "evaluate":
            from app.main import evaluate_attempt_task

            evaluate_attempt_task(task.payload["attemptId"])
        elif task.type == "close_expired":
            from app.main import close_expired_task

            close_expired_task(task.payload["attemptId"])
        elif task.type == "expire_invites":
            db = SessionLocal()
            try:
                db.execute(
                    update(Invite)
                    .where(Invite.status == "pending", Invite.expires_at <= utc_now())
                    .values(status="expired")
                )
                db.commit()
            finally:
                db.close()
        else:
            raise ValueError("Unsupported queued task type.")
    except Exception as exc:
        fail_task(task.id, task.attempts, type(exc).__name__)
        return True

    finish_task(task.id)
    return True
