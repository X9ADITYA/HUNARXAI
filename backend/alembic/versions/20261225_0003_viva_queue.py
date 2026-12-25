"""add viva lifecycle and recoverable queue state"""
from alembic import op
import sqlalchemy as sa

revision = "20261225_0003"
down_revision = "20261225_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("vivas", sa.Column("started_at", sa.DateTime(timezone=True), nullable=True), schema="app")
    op.add_column("vivas", sa.Column("change_code", sa.Text(), nullable=True), schema="app")
    op.add_column("vivas", sa.Column("change_client_id", sa.String(), nullable=True), schema="app")
    op.add_column("vivas", sa.Column("change_response", sa.JSON(), nullable=True), schema="app")
    op.add_column(
        "vivas",
        sa.Column("realtime_token_count", sa.Integer(), nullable=False, server_default="0"),
        schema="app",
    )
    op.add_column("tasks_queue", sa.Column("locked_at", sa.DateTime(timezone=True), nullable=True), schema="app")
    op.add_column("tasks_queue", sa.Column("last_error", sa.String(), nullable=True), schema="app")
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
