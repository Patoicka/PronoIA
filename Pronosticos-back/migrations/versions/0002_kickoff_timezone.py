"""Alinea el tipo de kickoff_at con el modelo histórico sin zona horaria.

Revision ID: 0002_kickoff_timezone
Revises: 0001_baseline
"""

from alembic import op
import sqlalchemy as sa

revision = "0002_kickoff_timezone"
down_revision = "0001_baseline"
branch_labels = None
depends_on = None


def upgrade() -> None:
    connection = op.get_bind()
    column = next(
        item for item in sa.inspect(connection).get_columns("matches")
        if item["name"] == "kickoff_at"
    )
    if connection.dialect.name == "postgresql" and getattr(column["type"], "timezone", False):
        op.alter_column(
            "matches", "kickoff_at", existing_nullable=True,
            type_=sa.DateTime(timezone=False),
            postgresql_using="kickoff_at AT TIME ZONE 'UTC'",
        )


def downgrade() -> None:
    raise RuntimeError("No se revierte la conversión de zona horaria automáticamente")
