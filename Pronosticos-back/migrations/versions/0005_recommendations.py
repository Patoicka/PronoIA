"""Conserva sugerencias y cuotas publicadas antes del partido.

Revision ID: 0005_recommendations
Revises: 0004_policy_acceptance
"""

from alembic import op
import sqlalchemy as sa

revision = "0005_recommendations"
down_revision = "0004_policy_acceptance"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("published_predictions", sa.Column("recommendations", sa.JSON(), nullable=True))
    op.add_column("published_predictions", sa.Column("recommendations_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("published_predictions", "recommendations_at")
    op.drop_column("published_predictions", "recommendations")
