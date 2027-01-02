"""add worker health and login rate-limit state"""
from alembic import op
import sqlalchemy as sa


revision = "20261225_0005"
down_revision = "20261225_0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 0001 builds the current models, so a new database already has these.
    tables = sa.inspect(op.get_bind()).get_table_names(schema="app")
    if "login_throttles" not in tables:
        op.create_table(
            "login_throttles",
            sa.Column("client_key", sa.String(), primary_key=True),
            sa.Column("window_started_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("attempts", sa.Integer(), nullable=False),
            schema="app",
        )
    if "worker_heartbeats" not in tables:
        op.create_table(
            "worker_heartbeats",
            sa.Column("id", sa.String(), primary_key=True),
            sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=False),
            schema="app",
        )


def downgrade() -> None:
    op.drop_table("worker_heartbeats", schema="app")
    op.drop_table("login_throttles", schema="app")
