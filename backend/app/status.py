ALLOWED_ATTEMPT_MOVES = {
    ("in_progress", "in_progress"),
    ("in_progress", "viva"),
    ("viva", "scoring"),
    ("scoring", "passed"),
    ("scoring", "failed"),
    ("scoring", "under_review"),
    ("under_review", "passed"),
    ("under_review", "failed"),
    ("under_review", "rejected"),
    ("under_review", "retest"),
}


def set_attempt_status(attempt, new_status: str) -> None:
    if attempt.status == new_status:
        return
    if (attempt.status, new_status) not in ALLOWED_ATTEMPT_MOVES:
        raise ValueError(f"Invalid attempt status move: {attempt.status} -> {new_status}")
    attempt.status = new_status
