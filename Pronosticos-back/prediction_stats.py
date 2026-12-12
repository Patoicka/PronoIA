"""Rendimiento real de los pronósticos publicados y resumen del backtest del modelo."""

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from models import PublishedPrediction

PERIODS = {"today", "7d", "30d"}


def _outcome(home: int, away: int) -> str:
    return "home" if home > away else "away" if home < away else "draw"


def _pick(markets: dict) -> str:
    return max(markets["1x2"], key=markets["1x2"].get)


def period_start(period: str, now: datetime) -> datetime:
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
    rows = (db.query(PublishedPrediction)
            .filter(PublishedPrediction.kickoff_at >= start,
                    PublishedPrediction.kickoff_at <= now)
            .all())
    evaluated = [row for row in rows if row.settled_at is not None]
    correct = sum(
        _pick(row.markets) == _outcome(row.final_home_score, row.final_away_score)
        for row in evaluated
    )
    return {"totalPredictions": len(rows), "evaluatedPredictions": len(evaluated),
            "correctPredictions": correct}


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
