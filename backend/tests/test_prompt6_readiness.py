import asyncio
import os
import time
from pathlib import Path
from uuid import uuid4

import httpx
import pytest
import yaml
from fastapi.testclient import TestClient
from jsonschema import Draft7Validator, FormatChecker
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

from app import main, task_queue, worker
from app.config import Settings, get_settings
from app.db import Base, get_db
from app.models import User
from app.seed import seed_demo


TEST_DATABASE_URL = os.getenv("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(
    not TEST_DATABASE_URL,
    reason="TEST_DATABASE_URL is required; this suite is PostgreSQL-only",
)
CONTRACT_PATH = Path(__file__).resolve().parents[2] / "contracts" / "openapi.yaml"


@pytest.fixture
def readiness_client():
    url = make_url(TEST_DATABASE_URL)
    if url.database != "hunar_test" or url.host not in ("localhost", "127.0.0.1", "::1", None):
        pytest.fail("Readiness tests may only use local PostgreSQL database hunar_test.")

    engine = create_engine(
        url,
        pool_pre_ping=True,
        pool_size=10,
        max_overflow=20,
    )
    with engine.begin() as connection:
        connection.execute(text("CREATE SCHEMA IF NOT EXISTS identity"))
        connection.execute(text("CREATE SCHEMA IF NOT EXISTS app"))
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    sessions = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    previous_sessions = (main.SessionLocal, task_queue.SessionLocal, worker.SessionLocal)
    previous_modes = (get_settings().worker_mode, get_settings().integrity_mode)
    main.SessionLocal = task_queue.SessionLocal = worker.SessionLocal = sessions
    get_settings().worker_mode = "separate"
    get_settings().integrity_mode = "fake"
    with sessions() as db:
        seed_demo(db)
        db.add_all(
            User(
                id=f"load-student-{index:02d}",
                type="student",
                candidate_code=f"L-{index:04d}",
            )
            for index in range(30)
        )
        db.commit()

    def override_db():
        db = sessions()
        try:
            yield db
        finally:
            db.close()

    main.app.dependency_overrides[get_db] = override_db
    try:
        with TestClient(main.app) as client:
            yield client, sessions
    finally:
        main.app.dependency_overrides.clear()
        main.SessionLocal, task_queue.SessionLocal, worker.SessionLocal = previous_sessions
        get_settings().worker_mode, get_settings().integrity_mode = previous_modes
        engine.dispose()


def _contract():
    return yaml.safe_load(CONTRACT_PATH.read_text(encoding="utf-8"))


def _validate_reply(contract, path: str, method: str, status: int, response) -> None:
    assert response.status_code == status, response.text
    response_schema = contract["paths"][path][method]["responses"][str(status)]
    if "$ref" in response_schema:
        response_schema = contract["components"]["responses"][
            response_schema["$ref"].split("/")[-1]
        ]
    schema = response_schema["content"][
        "application/json"
    ]["schema"]
    schema = _resolve_refs(schema, contract)
    schema = _json_schema_compatible(schema)
    Draft7Validator(
        schema,
        format_checker=FormatChecker(),
    ).validate(response.json())


def _resolve_refs(value, contract):
    if isinstance(value, list):
        return [_resolve_refs(item, contract) for item in value]
    if not isinstance(value, dict):
        return value
    if "$ref" in value:
        target = contract
        for part in value["$ref"].removeprefix("#/").split("/"):
            target = target[part.replace("~1", "/").replace("~0", "~")]
        return _resolve_refs(target, contract)
    return {key: _resolve_refs(item, contract) for key, item in value.items()}


def _json_schema_compatible(schema):
    if isinstance(schema, list):
        return [_json_schema_compatible(item) for item in schema]
    if not isinstance(schema, dict):
        return schema
    converted = {
        key: _json_schema_compatible(value)
        for key, value in schema.items()
        if key != "nullable"
    }
    if schema.get("nullable") and isinstance(schema.get("type"), str):
        converted["type"] = [schema["type"], "null"]
    return converted


def _headers(client: TestClient, user_id: str) -> dict[str, str]:
    login = client.post("/api/auth/demo-login", json={"userId": user_id})
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['token']}"}


def test_generated_openapi_matches_contract_routes_and_auth(readiness_client):
    contract = _contract()
    generated = main.app.openapi()

    assert set(generated["paths"]) == set(contract["paths"])
    assert generated["security"] == [{"bearerAuth": []}]
    assert generated["components"]["securitySchemes"]["bearerAuth"] == {
        "type": "http",
        "scheme": "bearer",
        "bearerFormat": "JWT",
    }
    for path, operations in contract["paths"].items():
        for method in ("get", "post", "put", "patch", "delete"):
            if method in operations:
                assert method in generated["paths"][path]
                generated_operation = generated["paths"][path][method]
                contract_operation = operations[method]
                assert generated_operation["responses"]["200"] == contract_operation["responses"]["200"]
                assert generated_operation.get("requestBody") == contract_operation.get("requestBody")
                expected_names = {
                    (parameter["in"], parameter["name"])
                    for parameter in contract_operation.get("parameters", [])
                }
                actual_names = {
                    (parameter["in"], parameter["name"])
                    for parameter in generated_operation.get("parameters", [])
                    if parameter["in"] != "header"
                }
                assert expected_names <= actual_names
                assert "422" in generated_operation["responses"]
                assert generated_operation["responses"]["422"]["content"][
                    "application/json"
                ]["schema"] == {"$ref": "#/components/schemas/Error"}

    assert generated["paths"]["/api/auth/demo-login"]["post"]["security"] == []


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("postgres://user:pass@localhost/hunar_test", "postgresql+psycopg://"),
        ("postgresql://user:pass@localhost/hunar_test", "postgresql+psycopg://"),
        ("postgresql+psycopg://user:pass@localhost/hunar_test", "postgresql+psycopg://"),
    ],
)
def test_railway_postgres_urls_use_installed_driver(value, expected):
    assert Settings(database_url=value).database_url.startswith(expected)


def test_live_replies_validate_against_public_contract(readiness_client):
    client, _ = readiness_client
    contract = _contract()
    student = _headers(client, "student-a")

    _validate_reply(
        contract,
        "/api/auth/demo-login",
        "post",
        200,
        client.post("/api/auth/demo-login", json={"userId": "student-b"}),
    )
    _validate_reply(
        contract,
        "/api/auth/demo-login",
        "post",
        401,
        client.post("/api/auth/demo-login", json={"userId": "not-seeded"}),
    )
    _validate_reply(contract, "/api/roles", "get", 200, client.get("/api/roles", headers=student))
    _validate_reply(
        contract,
        "/api/lessons",
        "get",
        200,
        client.get("/api/lessons", headers=student),
    )
    _validate_reply(
        contract,
        "/api/jobs",
        "get",
        200,
        client.get("/api/jobs", headers=student),
    )
    _validate_reply(
        contract,
        "/api/practice/{id}/run",
        "post",
        200,
        client.post(
            "/api/practice/practice-lesson-1/run",
            headers=_headers(client, "student-b"),
            json={"code": "SELECT 1"},
        ),
    )

    attempt = client.post(
        "/api/attempts",
        headers=student,
        json={"roleId": "data-analyst", "lang": "en", "consent": True},
    )
    _validate_reply(contract, "/api/attempts", "post", 200, attempt)
    attempt_id = attempt.json()["id"]
    _validate_reply(
        contract,
        "/api/attempts/{id}",
        "get",
        200,
        client.get(f"/api/attempts/{attempt_id}", headers=student),
    )
    client_id = str(uuid4())
    _validate_reply(
        contract,
        "/api/attempts/{id}/draft",
        "put",
        200,
        client.put(
            f"/api/attempts/{attempt_id}/draft",
            headers=student,
            json={"questionId": "q1", "value": "SELECT 1", "revision": 1},
        ),
    )
    _validate_reply(
        contract,
        "/api/attempts/{id}/run",
        "post",
        200,
        client.post(
            f"/api/attempts/{attempt_id}/run",
            headers=student,
            json={"questionId": "q1", "code": "SELECT 1"},
        ),
    )
    _validate_reply(
        contract,
        "/api/attempts/{id}/levels/{n}/submit",
        "post",
        200,
        client.post(
            f"/api/attempts/{attempt_id}/levels/1/submit",
            headers=student,
            json={"clientId": client_id, "answers": {"q1": "SELECT 1"}},
        ),
    )
    _validate_reply(
        contract,
        "/api/attempts/{id}/events",
        "post",
        200,
        client.post(
            f"/api/attempts/{attempt_id}/events",
            headers=student,
            json={
                "events": [
                    {
                        "clientId": str(uuid4()),
                        "type": "tab_hidden",
                        "at": "2026-12-25T10:00:00Z",
                        "level": 2,
                        "details": {"seconds": 3},
                    }
                ]
            },
        ),
    )


def test_thirty_students_autosave_and_submit_concurrently(readiness_client):
    client, _ = readiness_client
    students = []
    for index in range(30):
        user_id = f"load-student-{index:02d}"
        headers = _headers(client, user_id)
        started = client.post(
            "/api/attempts",
            headers=headers,
            json={"roleId": "data-analyst", "lang": "en", "consent": True},
        )
        assert started.status_code == 200, started.text
        students.append((headers, started.json()["id"]))

    async def send_batch(method: str, body_for):
        transport = httpx.ASGITransport(app=main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as async_client:
            async def send_one(headers, attempt_id):
                started_at = time.perf_counter()
                response = await async_client.request(
                    method,
                    f"/api/attempts/{attempt_id}/draft"
                    if method == "PUT"
                    else f"/api/attempts/{attempt_id}/levels/1/submit",
                    headers=headers,
                    json=body_for(),
                )
                elapsed_ms = (time.perf_counter() - started_at) * 1000
                return response.status_code, response.text, elapsed_ms

            return await asyncio.gather(*(send_one(*student) for student in students))

    autosaves = asyncio.run(
        send_batch(
            "PUT",
            lambda: {"questionId": "q1", "value": "SELECT 1", "revision": 1},
        )
    )
    submissions = asyncio.run(
        send_batch(
            "POST",
            lambda: {
                "clientId": str(uuid4()),
                "answers": {"q1": "SELECT 1"},
            },
        )
    )

    for phase, results in (("autosave", autosaves), ("submit", submissions)):
        errors = [
            (status, body)
            for status, body, _ in results
            if status != 200
        ]
        slowest_ms = max(elapsed for _, _, elapsed in results)
        print(
            f"30-student {phase}: slowest={slowest_ms:.1f}ms, "
            f"errors={len(errors)}"
        )
        assert not errors, errors[:3]


def test_health_reports_database_worker_and_integrity(readiness_client):
    client, _ = readiness_client
    task_queue.record_worker_heartbeat()

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "database": "ok",
        "worker": "ok",
        "integrity": "ok",
    }
    assert "secret" not in response.text.lower()


def test_paths_and_user_types_are_validated(readiness_client):
    client, _ = readiness_client
    employer = _headers(client, "employer-1")
    student = _headers(client, "student-a")

    assert client.get("/api/roles", headers=employer).status_code == 403
    assert client.get("/api/lessons", headers=employer).status_code == 403
    assert client.get("/api/jobs", headers=employer).status_code == 403

    invalid_attempt = client.get(
        f"/api/attempts/{'a' * 101}",
        headers=student,
    )
    assert invalid_attempt.status_code == 422
    assert invalid_attempt.json()["error"]["code"] == "VALIDATION"

    oversized_body = client.post(
        "/api/practice/example/run",
        headers=student,
        content=b"x" * (1024 * 1024 + 1),
    )
    assert oversized_body.status_code == 422
    assert oversized_body.json()["error"]["code"] == "VALIDATION"


def test_demo_login_is_rate_limited(readiness_client):
    client, _ = readiness_client

    responses = [
        client.post("/api/auth/demo-login", json={"userId": "not-seeded"})
        for _ in range(61)
    ]

    assert all(response.status_code == 401 for response in responses[:60])
    assert responses[-1].status_code == 409
    assert responses[-1].json()["error"]["code"] == "WRONG_STATE"
