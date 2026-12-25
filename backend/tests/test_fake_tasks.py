import asyncio
import json

from app.integrity_client import integrity_post


def test_fake_tasks_has_three_levels_and_no_seed_in_reply():
    reply = asyncio.run(integrity_post("/integrity/tasks", {
        "roleId": "data-analyst",
        "seed": "seed-must-be-hidden",
        "attemptNumber": 1,
    }))
    assert len(reply["levels"]) == 3
    text = json.dumps(reply)
    assert "seed-must-be-hidden" not in text
