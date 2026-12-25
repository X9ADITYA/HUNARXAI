"""job test requirements, applications from live tests and their review

Revision ID: 20261225_0007
Revises: 20261225_0006
"""
from alembic import op
import sqlalchemy as sa

revision = "20261225_0007"
down_revision = "20261225_0006"
branch_labels = None
depends_on = None


def _columns(table: str) -> set:
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table, schema="app")}


def upgrade() -> None:
    # 0001 builds the current models, so a new database may already have all of this.
    added = [
        ("jobs", sa.Column("description", sa.Text(), nullable=True)),
        ("jobs", sa.Column("tests", sa.JSON(), nullable=True)),
        ("live_tests", sa.Column("test_id", sa.String(), nullable=True)),
        ("live_tests", sa.Column("review_status", sa.String(), nullable=True)),
        ("live_tests", sa.Column("flags", sa.JSON(), nullable=True)),
        ("live_tests", sa.Column("ai_reviewed", sa.Boolean(), nullable=True)),
        ("live_tests", sa.Column("reviewer_id", sa.String(), nullable=True)),
        ("live_tests", sa.Column("review_note", sa.Text(), nullable=True)),
    ]
    for table, column in added:
        if column.name not in _columns(table):
            op.add_column(table, column, schema="app")
    op.alter_column("jobs", "role_id", existing_type=sa.String(), nullable=True, schema="app")
    if "live_applications" not in sa.inspect(op.get_bind()).get_table_names(schema="app"):
        op.create_table(
            "live_applications",
            sa.Column("id", sa.String(), primary_key=True),
            sa.Column("job_id", sa.String(), sa.ForeignKey("app.jobs.id"), nullable=False),
            sa.Column("student_id", sa.String(), sa.ForeignKey("app.users.id"), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("job_id", "student_id", name="uq_live_application"),
            schema="app",
        )


def downgrade() -> None:
    op.drop_table("live_applications", schema="app")
    for name in ("review_note", "reviewer_id", "ai_reviewed", "flags", "review_status", "test_id"):
        op.drop_column("live_tests", name, schema="app")
    op.drop_column("jobs", "tests", schema="app")
    op.drop_column("jobs", "description", schema="app")
