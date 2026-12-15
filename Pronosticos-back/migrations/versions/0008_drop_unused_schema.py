"""Retira tablas y columnas que el código ya no lee ni escribe.

- Tablas heredadas sin uso: managers, players, referees, player_match_stats, predictions.
- matches: estadísticas, formaciones y claves a managers/árbitros (el ETL solo
  escribe id, temporada, equipos, fecha, inicio, marcador y ganador).
- teams: city, altitude, stadium_name y market_value (el entrenamiento solo usa id y nombre).
- users: apellidos, teléfono y fecha de nacimiento, que el registro y el perfil ya no piden.
  is_active se conserva para poder desactivar cuentas.

El downgrade recrea la estructura vacía; los datos borrados solo vuelven con un respaldo.

Revision ID: 0008_drop_unused_schema
Revises: 0007_alternate_recommendations
"""

from alembic import op
import sqlalchemy as sa

revision = "0008_drop_unused_schema"
down_revision = "0007_alternate_recommendations"
branch_labels = None
depends_on = None

MATCH_FKS = (
    ("home_manager_id", "managers"),
    ("away_manager_id", "managers"),
    ("referee_id", "referees"),
)
MATCH_COLUMNS = (
    ("home_formation", sa.String()),
    ("away_formation", sa.String()),
    ("home_xG", sa.Float()),
    ("away_xG", sa.Float()),
    ("home_possession", sa.Float()),
    ("away_possession", sa.Float()),
    ("home_corners", sa.Integer()),
    ("away_corners", sa.Integer()),
    ("home_fouls", sa.Integer()),
    ("away_fouls", sa.Integer()),
    ("home_offsides", sa.Integer()),
    ("away_offsides", sa.Integer()),
    ("home_cards", sa.Integer()),
    ("away_cards", sa.Integer()),
)
TEAM_COLUMNS = (
    ("city", sa.String()),
    ("stadium_name", sa.String()),
    ("altitude", sa.Float()),
    ("market_value", sa.Float()),
)
USER_COLUMNS = (
    ("apellidos", sa.String(100)),
    ("fecha_nacimiento", sa.Date()),
    ("telefono", sa.String(30)),
)


def _columns(table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    # Primero lo que apunta a las tablas que se borran.
    match_columns = _columns("matches")
    for name, _target in MATCH_FKS:
        if name in match_columns:
            op.drop_column("matches", name)
    for name, _type in MATCH_COLUMNS:
        if name in match_columns:
            op.drop_column("matches", name)

    inspector = sa.inspect(op.get_bind())
    for table in ("player_match_stats", "predictions", "players", "managers", "referees"):
        if inspector.has_table(table):
            op.drop_table(table)

    team_columns = _columns("teams")
    for name, _type in TEAM_COLUMNS:
        if name in team_columns:
            op.drop_column("teams", name)

    user_columns = _columns("users")
    for name, _type in USER_COLUMNS:
        if name in user_columns:
            op.drop_column("users", name)


def downgrade() -> None:
    for name, type_ in USER_COLUMNS:
        # apellidos era NOT NULL: vuelve con cadena vacía para las filas actuales.
        default = sa.text("''") if name == "apellidos" else None
        op.add_column("users", sa.Column(name, type_, nullable=name != "apellidos", server_default=default))

    for name, type_ in TEAM_COLUMNS:
        op.add_column("teams", sa.Column(name, type_, nullable=True))

    op.create_table(
        "managers",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("name", sa.String()),
        sa.Column("tactical_style", sa.String()),
    )
    op.create_table(
        "referees",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("name", sa.String()),
        sa.Column("avg_cards_per_game", sa.Float()),
        sa.Column("strictness_index", sa.Float()),
    )
    op.create_table(
        "players",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("team_id", sa.Integer(), sa.ForeignKey("teams.id")),
        sa.Column("name", sa.String(), index=True),
        sa.Column("position", sa.String()),
    )
    op.create_table(
        "predictions",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("match_id", sa.Integer(), sa.ForeignKey("matches.id")),
        sa.Column("prediction_type", sa.String()),
        sa.Column("probability", sa.Float()),
        sa.Column("ai_confidence", sa.Float()),
        sa.Column("reasoning", sa.String()),
    )
    op.create_table(
        "player_match_stats",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("match_id", sa.Integer(), sa.ForeignKey("matches.id")),
        sa.Column("player_id", sa.Integer(), sa.ForeignKey("players.id")),
        sa.Column("team_id", sa.Integer(), sa.ForeignKey("teams.id")),
        sa.Column("minutes_played", sa.Integer()),
        sa.Column("starting_xi", sa.Boolean()),
        sa.Column("goals", sa.Integer()),
        sa.Column("assists", sa.Integer()),
        sa.Column("xG", sa.Float()),
        sa.Column("xA", sa.Float()),
        sa.Column("shots_total", sa.Integer()),
        sa.Column("shots_on_target", sa.Integer()),
        sa.Column("key_passes", sa.Integer()),
        sa.Column("saves", sa.Integer()),
        sa.Column("tackles", sa.Integer()),
        sa.Column("interceptions", sa.Integer()),
        sa.Column("fouls_committed", sa.Integer()),
        sa.Column("cards_yellow", sa.Integer()),
        sa.Column("cards_red", sa.Integer()),
    )

    for name, type_ in MATCH_COLUMNS:
        op.add_column("matches", sa.Column(name, type_, nullable=True))
    for name, target in MATCH_FKS:
        op.add_column("matches", sa.Column(name, sa.Integer(), sa.ForeignKey(f"{target}.id"), nullable=True))
