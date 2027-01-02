"""peer teaching sessions, groups, call signals and audio

Revision ID: 20261225_0008
Revises: 20261225_0007
"""
from alembic import op
import sqlalchemy as sa

revision = "20261225_0008"
down_revision = "20261225_0007"
branch_labels = None
depends_on = None


def _text(name: str, nullable: bool = False) -> sa.Column:
    return sa.Column(name, sa.String(), nullable=nullable)


def _number(name: str, nullable: bool = False) -> sa.Column:
    return sa.Column(name, sa.Integer(), nullable=nullable)


def _time(name: str, nullable: bool = True) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=nullable)


def _link(name: str, target: str, nullable: bool = False) -> sa.Column:
    return sa.Column(name, sa.String(), sa.ForeignKey(f"app.{target}.id"), nullable=nullable)


def upgrade() -> None:
    # 0001 builds the current models, so a new database may already have all of this.
    existing = sa.inspect(op.get_bind()).get_table_names(schema="app")

    def create(name: str, *items) -> None:
        if name not in existing:
            op.create_table(name, *items, schema="app")

    create(
        "peer_sessions",
        sa.Column("id", sa.String(), primary_key=True),
        _text("track"), _time("starts_at", False), _text("pace"), _time("created_at", False),
        sa.Column("challenges", sa.JSON(), nullable=True),
        _time("preparing_at"), _time("forming_at"), _time("formed_at"),
        sa.UniqueConstraint("starts_at", "track", name="uq_peer_session_slot"),
    )
    create(
        "peer_groups",
        sa.Column("id", sa.String(), primary_key=True),
        _link("session_id", "peer_sessions"), _number("number"),
        sa.Column("plan", sa.JSON(), nullable=False),
        sa.Column("challenges", sa.JSON(), nullable=False),
        sa.Column("questions", sa.JSON(), nullable=False),
        _text("report_status", True), _time("report_at"),
        sa.UniqueConstraint("session_id", "number", name="uq_peer_group_number"),
    )
    create(
        "peer_members",
        sa.Column("id", sa.String(), primary_key=True),
        _link("session_id", "peer_sessions"), _link("user_id", "users"), _text("lang"),
        _time("joined_at", False), _time("checked_in_at"), _time("last_seen_at"),
        _link("group_id", "peer_groups", True), _number("slot", True),
        sa.Column("report", sa.JSON(), nullable=True),
        sa.UniqueConstraint("session_id", "user_id", name="uq_peer_member"),
        sa.UniqueConstraint("group_id", "slot", name="uq_peer_member_slot"),
    )
    create(
        "peer_signals",
        sa.Column("id", sa.Integer(), primary_key=True),
        _link("group_id", "peer_groups"), _number("round"), _number("to_slot"), _text("kind"),
        sa.Column("data", sa.Text(), nullable=False),
        sa.Index("ix_peer_signals_inbox", "group_id", "round", "to_slot", "id"),
    )
    create(
        "peer_audio",
        sa.Column("id", sa.String(), primary_key=True),
        _link("session_id", "peer_sessions"), _link("group_id", "peer_groups"),
        _number("slot"), _number("phase"), _number("seq"), _time("received_at", False), _text("status"),
        sa.Column("text", sa.Text(), nullable=True),
        sa.UniqueConstraint("group_id", "slot", "phase", "seq", name="uq_peer_audio_piece"),
    )


def downgrade() -> None:
    for name in ("peer_audio", "peer_signals", "peer_members", "peer_groups", "peer_sessions"):
        op.drop_table(name, schema="app")
