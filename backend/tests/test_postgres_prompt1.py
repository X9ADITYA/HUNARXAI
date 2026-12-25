import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, delete, text
from sqlalchemy.orm import sessionmaker

from app.db import get_db
from app.main import app
from app.models import Base as AppBase, LoginThrottle
from app.seed import seed_demo


TEST_DATABASE_URL = os.getenv("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(
    not TEST_DATABASE_URL,
    reason="TEST_DATABASE_URL is required; this suite is PostgreSQL-only",
)


@pytest.fixture
def postgres_db():
    engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
    with engine.begin() as connection:
        connection.execute(text("CREATE SCHEMA IF NOT EXISTS identity"))
        connection.execute(text("CREATE SCHEMA IF NOT EXISTS app"))
    AppBase.metadata.create_all(engine)
    session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    db = session()
    db.execute(delete(LoginThrottle))
    db.commit()
    yield db
    db.close()
    with engine.begin() as connection:
        connection.execute(text("DROP SCHEMA IF EXISTS app CASCADE"))
        connection.execute(text("DROP SCHEMA IF EXISTS identity CASCADE"))


def test_login_seed_and_error_format(postgres_db):
    seed_demo(postgres_db)
    postgres_db.expire_all()

    def override_db():
        yield postgres_db

    app.dependency_overrides[get_db] = override_db
    client = TestClient(app)
    try:
        login = client.post("/api/auth/demo-login", json={"userId": "student-a"})
        assert login.status_code == 200
        assert login.json()["user"]["candidateCode"] == "C-7K2M"

        seed_demo(postgres_db)
        seed_demo(postgres_db)
        unknown = client.post("/api/auth/demo-login", json={"userId": "not-seeded"})
        assert unknown.status_code == 401
        assert unknown.json()["error"]["code"] == "UNAUTHENTICATED"

        bad = client.post("/api/auth/demo-login", json={})
        assert bad.status_code == 422
        assert set(bad.json()["error"]) == {"code", "message"}
    finally:
        app.dependency_overrides.clear()
        postgres_db.close()
