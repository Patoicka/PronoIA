"""Publica pronósticos futuros antes de que empiecen los partidos."""

from fastapi import Response

from api_client import fetch_upcoming_matches
from main import api_health, get_live_matches

LEAGUES = (39, 140, 135, 78, 61)


def prefetch() -> dict[int, int]:
    if not api_health()["prediction_ready"]:
        raise RuntimeError("No se pueden publicar pronósticos: faltan modelos o estado de equipos")
    # La consulta estricta distingue una liga sin partidos de un fallo del proveedor.
    for league_id in LEAGUES:
        fetch_upcoming_matches(league_id, strict=True)
    return {
        league_id: len(get_live_matches(Response(), league_id=league_id, include_odds=False))
        for league_id in LEAGUES
    }


if __name__ == "__main__":
    print(prefetch())
