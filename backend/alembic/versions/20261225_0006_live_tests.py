"""add the live code test"""
from alembic import op
import sqlalchemy as sa


revision = "20261225_0006"
down_revision = "20261225_0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 0001 builds the current models, so a new database already has this.
    if "live_tests" in sa.inspect(op.get_bind()).get_table_names(schema="app"):
        return
    op.create_table(
        "live_tests",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("user_id", sa.String(), sa.ForeignKey("app.users.id"), nullable=False),
        sa.Column("lang", sa.String(), nullable=False),
        sa.Column("public", sa.JSON(), nullable=False),
        sa.Column("private", sa.JSON(), nullable=False),
        sa.Column("steps", sa.JSON(), nullable=False),
        sa.Column("events", sa.JSON(), nullable=False),
        sa.Column("voice_tokens", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("recording_chunks", sa.Integer(), nullable=True),
        sa.Column("recording_missing", sa.Integer(), nullable=True),
        schema="app",
    )


def downgrade() -> None:
    op.drop_table("live_tests", schema="app")
