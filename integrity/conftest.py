import pytest

import judge0


@pytest.fixture(autouse=True)
def local_runner(monkeypatch):
    """Tests run code on this machine. The real Judge0 is NOT tested here."""
    monkeypatch.setattr(judge0, "_runner", judge0.LocalRunner())
