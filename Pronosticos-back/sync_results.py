"""Actualiza solo los resultados finales de pronósticos ya publicados.

Ejecución sugerida: una vez por hora. Requiere FOOTBALL_DATA_TOKEN y DATABASE_URL.
"""

import logging
import os

import requests

from api_client import FOOTBALL_DATA_BASE
from database import SessionLocal
from models import PublishedPrediction
from published_predictions import settle

logger = logging.getLogger(__name__)


def fetch_finished_matches(codes: tuple[str, ...]) -> dict[str, list[dict]]:
    """Descarga finales una vez por liga para compartirlos con otros trabajos."""
    token = os.getenv("FOOTBALL_DATA_TOKEN", "")
    if not token:
        raise RuntimeError("FOOTBALL_DATA_TOKEN no configurado")
    result = {}
    for code in codes:
        response = requests.get(
            f"{FOOTBALL_DATA_BASE}/competitions/{code}/matches",
            headers={"X-Auth-Token": token}, params={"status": "FINISHED"}, timeout=20,
        )
        response.raise_for_status()
        result[code] = response.json().get("matches", [])
    return result


def sync_finished(finished_by_competition: dict[str, list[dict]] | None = None) -> dict:
    if finished_by_competition is None and not os.getenv("FOOTBALL_DATA_TOKEN", ""):
        raise RuntimeError("FOOTBALL_DATA_TOKEN no configurado")
    with SessionLocal() as db:
        pending = db.query(PublishedPrediction.provider_match_id, PublishedPrediction.competition_code).filter(
            PublishedPrediction.settled_at.is_(None)
        ).all()
    counts = {"pending": len(pending), "settled": 0, "unavailable": 0}
    by_competition: dict[str, set[int]] = {}
    for match_id, code in pending:
        by_competition.setdefault(code, set()).add(match_id)
    for code, pending_ids in by_competition.items():
        try:
            matches = (finished_by_competition[code] if finished_by_competition is not None
                       else fetch_finished_matches((code,))[code])
            for match in matches:
                match_id = match.get("id")
                if match_id not in pending_ids:
                    continue
                score = (match.get("score") or {}).get("fullTime") or {}
                if score.get("home") is not None and score.get("away") is not None:
                    counts["settled"] += int(settle(match_id, score["home"], score["away"]))
        except requests.RequestException as exc:
            counts["unavailable"] += 1
            logger.warning("No se pudo consultar la competición %s: %s", code, exc)
    if counts["unavailable"]:
        raise RuntimeError(f"Sincronización incompleta: {counts}")
    return counts


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    print(sync_finished())
