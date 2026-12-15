"""Pronósticos nuevos para mercados que no existían en la publicación original.

Revision ID: 0006_supplemental_markets
Revises: 0005_recommendations
"""

from alembic import op
import sqlalchemy as sa

revision = "0006_supplemental_markets"
down_revision = "0005_recommendations"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("published_predictions", sa.Column("supplemental_markets", sa.JSON(), nullable=True))
    op.add_column("published_predictions", sa.Column("supplemental_published_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("published_predictions", sa.Column("supplemental_model_version", sa.String(length=50), nullable=True))


def downgrade() -> None:
    op.drop_column("published_predictions", "supplemental_model_version")
    op.drop_column("published_predictions", "supplemental_published_at")
    op.drop_column("published_predictions", "supplemental_markets")
