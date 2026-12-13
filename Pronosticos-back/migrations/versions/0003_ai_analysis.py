"""Guarda el análisis con IA de cada pronóstico publicado para no regenerarlo.

Revision ID: 0003_ai_analysis
Revises: 0002_kickoff_timezone
"""

from alembic import op
import sqlalchemy as sa

revision = "0003_ai_analysis"
down_revision = "0002_kickoff_timezone"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("published_predictions", sa.Column("ai_analysis", sa.Text(), nullable=True))
    op.add_column(
        "published_predictions",
        sa.Column("ai_analysis_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("published_predictions", "ai_analysis_at")
    op.drop_column("published_predictions", "ai_analysis")
