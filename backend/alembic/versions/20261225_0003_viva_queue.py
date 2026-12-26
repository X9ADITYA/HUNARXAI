"""add viva lifecycle and recoverable queue state"""
from alembic import op
import sqlalchemy as sa

revision = "20261225_0003"
down_revision = "20261225_0002"
branch_labels = None
depends_on = None


def _add_missing(table_name: str, *columns: sa.Column) -> None:
    # 0001 builds the current models, so a new database already has these.
    existing = {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table_name, schema="app")}
    for column in columns:
        if column.name not in existing:
            op.add_column(table_name, column, schema="app")


def upgrade() -> None:
    _add_missing(
        "vivas",
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("change_code", sa.Text(), nullable=True),
        sa.Column("change_client_id", sa.String(), nullable=True),
        sa.Column("change_response", sa.JSON(), nullable=True),
        sa.Column("realtime_token_count", sa.Integer(), nullable=False, server_default="0"),
    )
    _add_missing(
        "tasks_queue",
        sa.Column("locked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_error", sa.String(), nullable=True),
    )
    indexes = {i["name"] for i in sa.inspect(op.get_bind()).get_indexes("tasks_queue", schema="app")}
    if "ix_tasks_queue_ready" not in indexes:
        op.create_index(
            "ix_tasks_queue_ready",
            "tasks_queue",
            ["status", "available_at"],
            schema="app",
        )


def downgrade() -> None:
    op.drop_index("ix_tasks_queue_ready", table_name="tasks_queue", schema="app")
    op.drop_column("tasks_queue", "last_error", schema="app")
    op.drop_column("tasks_queue", "locked_at", schema="app")
    op.drop_column("vivas", "realtime_token_count", schema="app")
    op.drop_column("vivas", "change_response", schema="app")
    op.drop_column("vivas", "change_client_id", schema="app")
    op.drop_column("vivas", "change_code", schema="app")
    op.drop_column("vivas", "started_at", schema="app")
