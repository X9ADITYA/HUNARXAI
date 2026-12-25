ALLOWED_ATTEMPT_MOVES = {
    ("in_progress", "in_progress"),
    ("in_progress", "viva"),
    ("viva", "scoring"),
    ("scoring", "passed"),
    ("scoring", "failed"),
    ("scoring", "under_review"),
    ("under_review", "passed"),
    ("under_review", "failed"),
    ("under_review", "retest"),
}


def set_attempt_status(attempt, new_status: str) -> None:
    if attempt.status == new_status:
        return
    if (attempt.status, new_status) not in ALLOWED_ATTEMPT_MOVES:
        raise ValueError(f"Invalid attempt status move: {attempt.status} -> {new_status}")
    attempt.status = new_status


def set_review_decision_status(attempt, decision: str, score: int | None) -> str:
    if attempt.status != "under_review":
        raise ValueError(f"Invalid review decision from status: {attempt.status}")
    if decision == "clear":
        if score is None:
            raise ValueError("A score is required to clear a review.")
        new_status = "passed" if score >= 60 else "failed"
        set_attempt_status(attempt, new_status)
    elif decision == "retest":
        new_status = "retest"
        set_attempt_status(attempt, new_status)
    elif decision == "reject":
        new_status = "rejected"
        attempt.status = new_status
    else:
        raise ValueError(f"Invalid review decision: {decision}")
    return new_status
