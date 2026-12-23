"""Copia los datos publicados al front para la demo estática (npm run build:demo).

La demo no usa API, base de datos ni claves. Este script no consulta cuotas: solo
exporta las que ya se guardaron con cada sugerencia, sin gastar créditos.
"""

import json
from datetime import datetime, timezone
from pathlib import Path

from fastapi import Response
from fastapi.encoders import jsonable_encoder

import prediction_engine as prediction
from api_client import fetch_upcoming_matches
from database import SessionLocal
from live_matches_service import build_live_matches
from main import api_health
from prediction_stats import PERIODS, backtest_summary, compute_stats, pick_results
from prefetch_predictions import LEAGUES

TARGET = Path(__file__).resolve().parent.parent / "Pronosticos-front" / "src" / "demo"
DAYS_AHEAD = 45


def build_snapshot(now: datetime) -> dict:
    if not api_health()["prediction_ready"]:
        raise RuntimeError("Modelos o estado de equipos no disponibles")
    matches = {}
    for league_id in LEAGUES:
        # Consulta estricta: un fallo del proveedor no debe exportar una liga vacía.
        fetch_upcoming_matches(league_id, DAYS_AHEAD, strict=True)
        rows = build_live_matches(Response(), league_id=league_id, days_ahead=DAYS_AHEAD,
                                  include_odds=False, unlocked=True)
        matches[league_id] = [
            {key: value for key, value in row.items() if key != "bookmaker_markets"}
            for row in rows
            if datetime.fromisoformat(row["date"].replace("Z", "+00:00")) > now
        ]
    with SessionLocal() as db:
        return jsonable_encoder({
            "matches": matches,
            "results": pick_results(db, 300, now),
            "stats": {period: compute_stats(db, period, now) for period in sorted(PERIODS)},
            "backtest": backtest_summary(prediction.EVALUATION),
        })


def main() -> None:
    now = datetime.now(timezone.utc)
    snapshot = build_snapshot(now)
    TARGET.mkdir(parents=True, exist_ok=True)
    for name, data in (("snapshot", snapshot), ("meta", {"generatedAt": now.isoformat()})):
        (TARGET / f"{name}.json").write_text(
            json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print({"partidos": {k: len(v) for k, v in snapshot["matches"].items()},
           "resultados": len(snapshot["results"]), "stats": snapshot["stats"]})


if __name__ == "__main__":
    main()
