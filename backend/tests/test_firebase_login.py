"""Firebase sign-in: only genuine tokens for our project, and account types are fixed."""
import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa

from app import firebase
from app.config import get_settings
from app.identity_vault import get_person
from tests.test_postgres_prompt2 import TEST_DATABASE_URL, postgres_client  # noqa: F401

KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
PROJECT = "demo-project"


def token(key=KEY, **changes):
    now = int(time.time())
    claims = {
        "sub": "uid-1", "aud": PROJECT, "iss": "https://securetoken.google.com/" + PROJECT,
        "iat": now, "exp": now + 600, "email": "made.up@example.com", "name": "Made Up",
    }
    return jwt.encode({**claims, **changes}, key, algorithm="RS256", headers={"kid": "k1"})


@pytest.fixture(autouse=True)
def fake_google_keys(monkeypatch):
    class Keys:
        def get_signing_key_from_jwt(self, _):
            return type("Signing", (), {"key": KEY.public_key()})

    monkeypatch.setattr(firebase, "_keys", Keys)


def test_accepts_only_our_project_and_googles_signature():
    assert firebase.verify(token(), PROJECT)["sub"] == "uid-1"
    other = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    for bad in (token(aud="someone-else"), token(exp=int(time.time()) - 60), token(key=other), "junk"):
        with pytest.raises(jwt.PyJWTError):
            firebase.verify(bad, PROJECT)


@pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is required")
def test_sign_in_creates_one_account_and_keeps_its_type(postgres_client, monkeypatch):  # noqa: F811
    client, sessions = postgres_client
    monkeypatch.setattr(get_settings(), "firebase_project_id", PROJECT)
    first = client.post("/api/auth/firebase", json={"idToken": token(), "accountType": "student"}).json()
    again = client.post("/api/auth/firebase", json={"idToken": token(), "accountType": "employer"}).json()
    assert first["user"]["type"] == again["user"]["type"] == "student"
    assert first["user"]["candidateCode"] == again["user"]["candidateCode"].upper()
    with sessions() as db:
        person = get_person(db, first["user"]["candidateCode"])
        assert (person.name, person.email) == ("Made Up", "made.up@example.com")
    assert "Made Up" not in str(first) and "made.up" not in str(first)
    headers = {"Authorization": "Bearer " + first["token"]}
    assert client.get("/api/roles", headers=headers).status_code == 200
    assert client.post("/api/auth/firebase", json={"idToken": "junk", "accountType": "student"}).status_code == 401
    assert client.post("/api/auth/firebase", json={"idToken": token(), "accountType": "reviewer"}).status_code == 422


def test_demo_login_is_closed_on_a_public_website(postgres_client, monkeypatch):  # noqa: F811
    client, _ = postgres_client
    login = lambda user: client.post("/api/auth/demo-login", json={"userId": user}).status_code  # noqa: E731
    assert login("reviewer-1") == 200  # a local setup
    monkeypatch.setattr(get_settings(), "frontend_origin", "https://hunarx.example.com")
    assert [login(u) for u in ("student-a", "employer-1", "reviewer-1")] == [401, 401, 401]
    monkeypatch.setattr(get_settings(), "demo_login", "student, employer")
    assert [login(u) for u in ("student-a", "employer-1", "reviewer-1")] == [200, 200, 401]
