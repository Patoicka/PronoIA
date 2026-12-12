"""Esquema inicial y columna de inicio real del partido.

Revision ID: 0001_baseline
Revises:
"""

from alembic import op
import sqlalchemy as sa

from migrations.schema_v1 import Base

revision = "0001_baseline"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Crea tablas faltantes y completa el esquema de bases ya existentes."""
    connection = op.get_bind()
    Base.metadata.create_all(bind=connection)
    inspector = sa.inspect(connection)
    if inspector.has_table("matches") and not any(
        column["name"] == "kickoff_at" for column in inspector.get_columns("matches")
    ):
        op.add_column("matches", sa.Column("kickoff_at", sa.DateTime(timezone=False), nullable=True))


def downgrade() -> None:
    raise RuntimeError("La migración inicial no tiene downgrade automático; restaura un respaldo")
