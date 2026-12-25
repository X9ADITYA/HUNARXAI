"""add prompt 4 apply, invite and identity view support"""
from alembic import op
import sqlalchemy as sa

revision = "20261225_0004"
down_revision = "20261225_0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    columns = {
        column["name"]
        for column in sa.inspect(op.get_bind()).get_columns("jobs", schema="app")
    }
    if "employer_id" not in columns:
        op.add_column(
            "jobs",
            sa.Column("employer_id", sa.String(), nullable=True),
            schema="app",
        )
        op.create_foreign_key(
            "fk_jobs_employer_id_users",
            "jobs",
            "users",
            ["employer_id"],
            ["id"],
            source_schema="app",
            referent_schema="app",
        )
    if "keywords" not in columns:
        op.add_column(
            "jobs",
            sa.Column("keywords", sa.JSON(), nullable=False, server_default="[]"),
            schema="app",
        )
    op.execute("UPDATE app.jobs SET employer_id = 'employer-1' WHERE id = 'job-1'")
    op.execute("UPDATE app.jobs SET keywords = '[\"SQL\", \"Python\", \"data cleaning\"]'::json WHERE id = 'job-1'")
    tables = sa.inspect(op.get_bind()).get_table_names(schema="app")
    if "identity_views" not in tables:
        op.create_table(
            "identity_views",
            sa.Column("id", sa.String(), primary_key=True),
            sa.Column("invite_id", sa.String(), sa.ForeignKey("app.invites.id"), nullable=False),
            sa.Column("employer_id", sa.String(), sa.ForeignKey("app.users.id"), nullable=False),
            sa.Column("viewed_at", sa.DateTime(timezone=True), nullable=False),
            schema="app",
        )


def downgrade() -> None:
    op.drop_table("identity_views", schema="app")
    op.drop_column("jobs", "keywords", schema="app")
    op.drop_column("jobs", "employer_id", schema="app")
