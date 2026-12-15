"""Captura separada de cuotas de mercados alternativos por evento.

Revision ID: 0007_alternate_recommendations
Revises: 0006_supplemental_markets
"""

from alembic import op
import sqlalchemy as sa

revision = "0007_alternate_recommendations"
down_revision = "0006_supplemental_markets"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("published_predictions", sa.Column("alternate_recommendations", sa.JSON(), nullable=True))
    op.add_column("published_predictions", sa.Column("alternate_recommendations_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("published_predictions", "alternate_recommendations_at")
    op.drop_column("published_predictions", "alternate_recommendations")
