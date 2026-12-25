import os

from sqlalchemy import text

from app.db import Base, SessionLocal, engine
from app.seed import seed_demo


def reset_demo() -> None:
    if os.environ.get("ALLOW_DEMO_RESET") != "true":
        raise SystemExit("Refusing demo reset unless ALLOW_DEMO_RESET=true.")

    if (
        engine.url.database != "hunar_test"
        or engine.url.host not in ("localhost", "127.0.0.1", "::1", None)
    ):
        raise SystemExit("Demo reset is restricted to local PostgreSQL database hunar_test.")

    quote = engine.dialect.identifier_preparer.quote
    tables = ", ".join(
        f"{quote(table.schema)}.{quote(table.name)}"
        for table in Base.metadata.sorted_tables
    )
    with SessionLocal() as db:
        try:
            db.execute(text(f"TRUNCATE TABLE {tables} CASCADE"))
            seed_demo(db)
        except Exception:
            db.rollback()
            raise


def main() -> None:
    reset_demo()
    print("Demo data reset and seeded.")


if __name__ == "__main__":
    main()
