import httpx
import pytest

import judge0
import live


def test_no_key_means_voice_is_off(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    with pytest.raises(judge0.RunnerBusy):
        live.mint()


def test_token_locks_the_instructions_and_hides_the_key(monkeypatch):
    sent = {}

    def fake_post(url, headers, json, timeout):
        sent.update(headers=headers, body=json)
        return httpx.Response(200, json={"name": "auth_tokens/abc"}, request=httpx.Request("POST", url))

    monkeypatch.setenv("GEMINI_API_KEY", "secret-key")
    monkeypatch.setattr(httpx, "post", fake_post)
    reply = live.mint()
    assert reply["token"] == "auth_tokens/abc"
    assert live.mint(1)["model"] != reply["model"]  # another free allowance
    assert "secret-key" not in str(reply)
    assert sent["body"]["uses"] == 1
    assert "a hint is cheating" in sent["body"]["bidiGenerateContentSetup"]["systemInstruction"]["parts"][0]["text"]
