"""instant rooms, the shared board, employer notifications and student analyses

Revision ID: 20261225_0011
Revises: 20261225_0010
"""
from alembic import op
import sqlalchemy as sa

revision = "20261225_0011"
down_revision = "20261225_0010"
branch_labels = None
depends_on = None

ADDED = [
    ("peer_sessions", "room_code", sa.String()),
    ("peer_sessions", "over_at", sa.DateTime(timezone=True)),
    ("live_applications", "seen_at", sa.DateTime(timezone=True)),
]


def upgrade() -> None:
    # 0001 builds the current models, so a new database may already have all of this.
    found = sa.inspect(op.get_bind())
    tables = found.get_table_names(schema="app")
    for table, name, kind in ADDED:
        if name not in {c["name"] for c in found.get_columns(table, schema="app")}:
            op.add_column(table, sa.Column(name, kind, nullable=True), schema="app")
    if "uq_peer_session_room" not in {c["name"] for c in found.get_unique_constraints("peer_sessions", schema="app")}:
        op.create_unique_constraint("uq_peer_session_room", "peer_sessions", ["room_code"], schema="app")
    if "peer_traces" not in tables:
        op.create_table(
            "peer_traces",
            sa.Column("id", sa.String(), primary_key=True),
            sa.Column("session_id", sa.String(), sa.ForeignKey("app.peer_sessions.id"), nullable=False),
            sa.Column("group_id", sa.String(), sa.ForeignKey("app.peer_groups.id"), nullable=False),
            sa.Column("slot", sa.Integer(), nullable=False),
            sa.Column("phase", sa.Integer(), nullable=False),
            sa.Column("seq", sa.Integer(), nullable=False),
            sa.Column("data", sa.LargeBinary(), nullable=False),
            sa.UniqueConstraint("group_id", "slot", "phase", "seq", name="uq_peer_trace_piece"),
            schema="app",
        )
    if "student_analyses" not in tables:
        op.create_table(
            "student_analyses",
            sa.Column("user_id", sa.String(), sa.ForeignKey("app.users.id"), primary_key=True),
            sa.Column("score", sa.Integer(), nullable=True),
            sa.Column("analysis", sa.JSON(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            schema="app",
        )


def downgrade() -> None:
    op.drop_table("student_analyses", schema="app")
    op.drop_table("peer_traces", schema="app")
    op.drop_constraint("uq_peer_session_room", "peer_sessions", schema="app")
    for table, name, _ in reversed(ADDED):
        op.drop_column(table, name, schema="app")
