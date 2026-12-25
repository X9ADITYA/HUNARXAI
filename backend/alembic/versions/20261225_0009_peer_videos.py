"""video pieces of the peer teaching test

Revision ID: 20261225_0009
Revises: 20261225_0008
"""
from alembic import op
import sqlalchemy as sa

revision = "20261225_0009"
down_revision = "20261225_0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 0001 builds the current models, so a new database may already have it.
    if "peer_videos" in sa.inspect(op.get_bind()).get_table_names(schema="app"):
        return
    op.create_table(
        "peer_videos",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("session_id", sa.String(), sa.ForeignKey("app.peer_sessions.id"), nullable=False),
        sa.Column("group_id", sa.String(), sa.ForeignKey("app.peer_groups.id"), nullable=False),
        sa.Column("slot", sa.Integer(), nullable=False),
        sa.Column("phase", sa.Integer(), nullable=False),
        sa.Column("seq", sa.Integer(), nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("bytes", sa.Integer(), nullable=False),
        sa.UniqueConstraint("group_id", "slot", "phase", "seq", name="uq_peer_video_piece"),
        schema="app",
    )


def downgrade() -> None:
    op.drop_table("peer_videos", schema="app")
