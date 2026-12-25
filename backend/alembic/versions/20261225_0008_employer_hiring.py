"""job details, shortlisting and resumes

Revision ID: 20261225_0008
Revises: 20261225_0007
"""
from alembic import op
import sqlalchemy as sa

revision = "20261225_0008"
down_revision = "20261225_0007"
branch_labels = None
depends_on = None

ADDED = [
    ("jobs", "location", sa.String()),
    ("jobs", "work_type", sa.String()),
    ("jobs", "pay", sa.String()),
    ("jobs", "closed_at", sa.DateTime(timezone=True)),
    ("live_applications", "stage", sa.String()),
    ("live_applications", "note", sa.Text()),
]


def upgrade() -> None:
    # 0001 builds the current models, so a new database may already have all of this.
    found = sa.inspect(op.get_bind())
    for table, name, kind in ADDED:
        if name not in {c["name"] for c in found.get_columns(table, schema="app")}:
            op.add_column(table, sa.Column(name, kind, nullable=True), schema="app")
    if "resumes" not in found.get_table_names(schema="identity"):
        op.create_table(
            "resumes",
            sa.Column("person_id", sa.String(), sa.ForeignKey("identity.people.id"), primary_key=True),
            sa.Column("content", sa.LargeBinary(), nullable=False),
            sa.Column("uploaded_at", sa.DateTime(timezone=True), nullable=False),
            schema="identity",
        )


def downgrade() -> None:
    op.drop_table("resumes", schema="identity")
    for table, name, _ in reversed(ADDED):
        op.drop_column(table, name, schema="app")
