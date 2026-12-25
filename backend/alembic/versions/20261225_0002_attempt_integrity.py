"""persist attempt response snapshots and level durations"""
from alembic import op
import sqlalchemy as sa

revision = "20261225_0002"
down_revision = "20261225_0001"
branch_labels = None
depends_on = None


def _columns(table_name: str) -> set[str]:
    inspector = sa.inspect(op.get_bind())
    return {column["name"] for column in inspector.get_columns(table_name, schema="app")}


def _unique_constraints(table_name: str) -> set[str | None]:
    inspector = sa.inspect(op.get_bind())
    return {
        constraint["name"]
        for constraint in inspector.get_unique_constraints(table_name, schema="app")
    }


def upgrade() -> None:
    if "duration_minutes" not in _columns("attempt_levels"):
        op.add_column(
            "attempt_levels",
            sa.Column("duration_minutes", sa.Integer(), nullable=False, server_default="20"),
            schema="app",
        )
    if "response" not in _columns("level_submissions"):
        op.add_column("level_submissions", sa.Column("response", sa.JSON(), nullable=True), schema="app")
    late_answer_columns = _columns("late_answers")
    if "accepted_answers" not in late_answer_columns:
        op.add_column(
            "late_answers",
            sa.Column("accepted_answers", sa.JSON(), nullable=True),
            schema="app",
        )
        op.execute(
            "UPDATE app.late_answers SET accepted_answers = answers "
            "WHERE accepted_answers IS NULL"
        )
        op.alter_column(
            "late_answers",
            "accepted_answers",
            nullable=False,
            schema="app",
        )
    if "response" not in late_answer_columns:
        op.add_column("late_answers", sa.Column("response", sa.JSON(), nullable=True), schema="app")
    if "uq_late_answer_client" not in _unique_constraints("late_answers"):
        op.create_unique_constraint(
            "uq_late_answer_client",
            "late_answers",
            ["attempt_id", "level_number", "client_id"],
            schema="app",
        )
    if "uq_run_throttle_user" not in _unique_constraints("run_throttle"):
        op.create_unique_constraint("uq_run_throttle_user", "run_throttle", ["user_id"], schema="app")


def downgrade() -> None:
    op.drop_constraint("uq_run_throttle_user", "run_throttle", schema="app")
    op.drop_constraint("uq_late_answer_client", "late_answers", schema="app")
    op.drop_column("late_answers", "response", schema="app")
    op.drop_column("late_answers", "accepted_answers", schema="app")
    op.drop_column("level_submissions", "response", schema="app")
    op.drop_column("attempt_levels", "duration_minutes", schema="app")
