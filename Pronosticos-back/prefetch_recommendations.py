"""Publica sugerencias prospectivas con una captura de cuotas por liga.

Usa h2h y totals en una región (hasta 10 créditos para cinco ligas) y hasta
dos eventos por liga con doble oportunidad y líneas alternativas (hasta 20
créditos más). No ejecutar cada hora en plan gratuito.
"""

from fastapi import Response

from api_client import fetch_upcoming_matches
from live_matches_service import build_live_matches
from main import api_health
from prefetch_predictions import LEAGUES


def prefetch() -> dict[int, dict[str, int]]:
    if not api_health()["prediction_ready"]:
        raise RuntimeError("Modelos o estado de equipos no disponibles")
    for league_id in LEAGUES:
        fetch_upcoming_matches(league_id, strict=True)
    summary = {}
    for league_id in LEAGUES:
        rows = build_live_matches(Response(), league_id=league_id, days_ahead=7,
                                  include_odds=True, unlocked=True,
                                  odds_markets="h2h,totals", alternate_budget=2)
        summary[league_id] = {
            "matches": len(rows),
            "with_recommendations": sum(bool(row.get("recommendations")) for row in rows),
        }
    return summary


if __name__ == "__main__":
    print(prefetch())
