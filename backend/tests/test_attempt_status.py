import pytest

from app.status import set_attempt_status


class Attempt:
    def __init__(self, status):
        self.status = status


def test_allowed_status_move():
    attempt = Attempt("in_progress")
    set_attempt_status(attempt, "viva")
    assert attempt.status == "viva"


def test_invalid_status_move_is_rejected():
    attempt = Attempt("passed")
    with pytest.raises(ValueError):
        set_attempt_status(attempt, "in_progress")


def test_rejected_status_requires_a_review_decision():
    attempt = Attempt("under_review")
    with pytest.raises(ValueError):
        set_attempt_status(attempt, "rejected")
