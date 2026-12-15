"""Rendimiento real de los pronósticos publicados y resumen del backtest del modelo.

Solo cuenta la sugerencia principal de cada partido: la opción con cuota capturada
antes del inicio que se muestra como «Sugerencia» en la lista y en el modal. Los
partidos sin sugerencia (p. ej. anteriores a la captura de cuotas) no entran.
"""

import os
from datetime import date, datetime, timedelta, timezone

from sqlalchemy.orm import Session

from models import PublishedPrediction
from recommendations import rank_recommendations, uses_legacy_primary

PERIODS = {"today", "7d", "30d", "all"}


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def results_since() -> datetime | None:
    """Fecha de corte opcional (RESULTS_SINCE=AAAA-MM-DD): lo anterior deja de contar
    sin borrarse. Sirve para empezar de cero tras reentrenar el modelo."""
    raw = os.getenv("RESULTS_SINCE", "").strip()
    if not raw:
        return None
    day = date.fromisoformat(raw)
    return datetime(day.year, day.month, day.day, tzinfo=timezone.utc)


def primary_pick(row: PublishedPrediction) -> dict | None:
    """Sugerencia principal con las capturas de cuota hechas antes del inicio."""
    kickoff = _utc(row.kickoff_at)

    def before(captured_at: datetime | None) -> bool:
        return captured_at is not None and _utc(captured_at) < kickoff

    base = row.recommendations if before(row.recommendations_at) else None
    alternates = row.alternate_recommendations if before(row.alternate_recommendations_at) else None
    ranked = rank_recommendations(base, alternates, legacy_primary=uses_legacy_primary(kickoff))
    return ranked[0] if ranked else None


def pick_won(market: str, home: int, away: int) -> bool:
    goals = home + away
    return {
        "home": home > away,
        "draw": home == away,
        "away": home < away,
        "over25": goals > 2,
        "under35": goals < 4,
        "dc_1x": home >= away,
        "dc_x2": away >= home,
    }[market]


def _counted(query, now: datetime):
    """Pronósticos publicados antes del partido, desde el corte si lo hay."""
    query = query.filter(PublishedPrediction.published_at < PublishedPrediction.kickoff_at)
    since = results_since()
    if since is not None:
        query = query.filter(PublishedPrediction.kickoff_at >= since)
    return query


def period_start(period: str, now: datetime) -> datetime | None:
    if period == "all":
        return None
    if period == "today":
        return now.replace(hour=0, minute=0, second=0, microsecond=0)
    return now - timedelta(days=7 if period == "7d" else 30)


def compute_stats(db: Session, period: str, now: datetime | None = None) -> dict:
    """Solo cuenta partidos ya empezados dentro del periodo.

    Los pronósticos de partidos futuros no entran: se publican cuando alguien
    consulta la liga y harían crecer el total sin que haya nada que evaluar.
    """
    now = now or datetime.now(timezone.utc)
    start = period_start(period, now)
    query = _counted(db.query(PublishedPrediction), now).filter(PublishedPrediction.kickoff_at <= now)
    if start is not None:
        query = query.filter(PublishedPrediction.kickoff_at >= start)
    picks = [(row, pick) for row in query.all() if (pick := primary_pick(row)) is not None]
    evaluated = [(row, pick) for row, pick in picks if row.settled_at is not None]
    correct = sum(pick_won(pick["market"], row.final_home_score, row.final_away_score)
                  for row, pick in evaluated)
    return {"totalPredictions": len(picks), "evaluatedPredictions": len(evaluated),
            "correctPredictions": correct}


def pick_results(db: Session, limit: int = 200, now: datetime | None = None) -> list[dict]:
    """Sugerencias principales publicadas: terminadas (acertada/fallada) y pendientes."""
    now = now or datetime.now(timezone.utc)
    rows = (_counted(db.query(PublishedPrediction), now)
            .order_by(PublishedPrediction.kickoff_at.desc())
            .all())
    result = []
    for row in rows:
        pick = primary_pick(row)
        if pick is None:
            continue
        settled = row.settled_at is not None
        result.append({
            "match_id": row.provider_match_id,
            "competition": row.competition_code,
            "home_team": row.home_team,
            "away_team": row.away_team,
            "kickoff_at": row.kickoff_at,
            "published_at": row.published_at,
            "home_score": row.final_home_score if settled else None,
            "away_score": row.final_away_score if settled else None,
            "status": ("won" if pick_won(pick["market"], row.final_home_score, row.final_away_score)
                       else "lost") if settled else "pending",
            "pick": {key: pick.get(key) for key in
                     ("market", "label", "probability", "odd", "ev", "category", "bookmaker")},
        })
        if len(result) >= limit:
            break
    return result


def backtest_summary(evaluation: dict) -> dict | None:
    """Acierto 1X2 del modelo en partidos que no vio al entrenar (holdout temporal)."""
    holdout = evaluation.get("markets", {}).get("1x2", {}).get("holdout")
    if not holdout or not holdout.get("n"):
        return None
    baseline = holdout.get("frequency_baseline") or {}
    return {
        "market": "1x2",
        "matches": holdout["n"],
        "accuracy": round(holdout["accuracy"] * 100, 1),
        "baselineAccuracy": (round(baseline["accuracy"] * 100, 1)
                             if baseline.get("accuracy") is not None else None),
        "from": holdout.get("from"),
        "to": evaluation.get("date_to"),
        "modelVersion": evaluation.get("model_version", "unknown"),
    }
