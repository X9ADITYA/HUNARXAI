"""The code that opens the admin panel."""
import pytest

from app import main
from app.config import get_settings
from tests.test_postgres_prompt2 import TEST_DATABASE_URL, postgres_client  # noqa: F401

pytestmark = pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is required")


def enter(client, code):
    return client.post("/api/auth/admin-code", json={"code": code})


def test_only_the_right_code_opens_the_panel(postgres_client, monkeypatch):  # noqa: F811
    client, _ = postgres_client
    assert enter(client, "anything").status_code == 409  # not set up
    monkeypatch.setattr(get_settings(), "admin_code", "Made Up-Code")
    assert enter(client, "made up").status_code == 401
    assert enter(client, "!").status_code == 401
    for _ in range(2):  # the account is made once
        reply = enter(client, " MADEUP code")
        assert reply.status_code == 200 and reply.json()["user"]["type"] == "reviewer"
    headers = {"Authorization": "Bearer " + reply.json()["token"]}
    assert client.get("/api/admin/students", headers=headers).status_code == 200


def test_guessing_is_stopped(postgres_client, monkeypatch):  # noqa: F811
    client, _ = postgres_client
    monkeypatch.setattr(get_settings(), "admin_code", "right")
    for _ in range(main.MAX_CODE_TRIES):
        assert enter(client, "wrong").status_code == 401
    assert enter(client, "right").status_code == 409
