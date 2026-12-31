"""teach the AI sessions

Revision ID: 20261231_0012
Revises: 20261225_0011
"""
from alembic import op
import sqlalchemy as sa

revision = "20261231_0012"
down_revision = "20261225_0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 0001 builds the current models, so a new database may already have this table.
    if "teach_sessions" in sa.inspect(op.get_bind()).get_table_names(schema="app"):
        return
    op.create_table(
        "teach_sessions",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("user_id", sa.String(), sa.ForeignKey("app.users.id"), nullable=False),
        sa.Column("topic_id", sa.String(), nullable=False),
        sa.Column("lang", sa.String(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("steps", sa.JSON(), nullable=False),
        sa.Column("events", sa.JSON(), nullable=False),
        sa.Column("report", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        schema="app",
    )


def downgrade() -> None:
    op.drop_table("teach_sessions", schema="app")
