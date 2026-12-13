"""Guarda qué versión de las Políticas aceptó cada usuario y cuándo.

Revision ID: 0004_policy_acceptance
Revises: 0003_ai_analysis
"""

from alembic import op
import sqlalchemy as sa

revision = "0004_policy_acceptance"
down_revision = "0003_ai_analysis"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("politicas_version", sa.String(length=20), nullable=True))
    op.add_column(
        "users", sa.Column("politicas_aceptadas_at", sa.DateTime(timezone=True), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("users", "politicas_aceptadas_at")
    op.drop_column("users", "politicas_version")
