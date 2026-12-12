"""Métricas de pronósticos publicados antes del partido y ya liquidados."""

import json
import math
from collections import defaultdict
from datetime import datetime, timezone


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _probabilities(markets: dict) -> tuple[list[float], float | None]:
    outcome = markets["1x2"]
    probabilities = [float(outcome[key]) / 100 for key in ("home", "draw", "away")]
    if not all(math.isfinite(p) and 0 <= p <= 1 for p in probabilities):
        raise ValueError("Probabilidades 1X2 fuera de rango")
    if abs(sum(probabilities) - 1) > 0.002:
        raise ValueError("Probabilidades 1X2 no suman 100 %")
    over = markets.get("over25")
    if over is not None:
        over = float(over) / 100
        if not math.isfinite(over) or not 0 <= over <= 1:
            raise ValueError("Probabilidad over25 fuera de rango")
    return probabilities, over


def _summary(items: list[dict]) -> dict:
    if not items:
        return {"n": 0, "accuracy": None, "log_loss": None, "brier": None}
    n = len(items)
    return {
        "n": n,
        "accuracy": sum(item["correct"] for item in items) / n,
        "log_loss": sum(item["log_loss"] for item in items) / n,
        "brier": sum(item["brier"] for item in items) / n,
    }


def build_report(rows, now: datetime | None = None) -> dict:
    """Excluye publicaciones tardías y datos inválidos de las métricas."""
    now = _utc(now or datetime.now(timezone.utc))
    result = {"total": 0, "pending": 0, "overdue": 0, "late": 0, "invalid": 0}
    scored: dict[str, list[dict]] = defaultdict(list)
    by_version: dict[str, dict[str, list[dict]]] = defaultdict(lambda: defaultdict(list))
    by_competition: dict[str, dict[str, list[dict]]] = defaultdict(lambda: defaultdict(list))
    calibration: dict[str, list[list[float]]] = defaultdict(lambda: [[] for _ in range(10)])
    for row in rows:
        result["total"] += 1
        if _utc(row.published_at) >= _utc(row.kickoff_at):
            result["late"] += 1
            continue
        if row.settled_at is None:
            result["pending"] += 1
            result["overdue"] += int(_utc(row.kickoff_at) < now)
            continue
        try:
            if (not isinstance(row.final_home_score, int) or isinstance(row.final_home_score, bool)
                    or not isinstance(row.final_away_score, int) or isinstance(row.final_away_score, bool)
                    or min(row.final_home_score, row.final_away_score) < 0):
                raise ValueError("Marcador inválido")
            probs, over = _probabilities(row.markets)
        except (KeyError, TypeError, ValueError, OverflowError):
            result["invalid"] += 1
            continue
        outcome = 0 if row.final_home_score > row.final_away_score else 2 if row.final_home_score < row.final_away_score else 1
        item = {
            "correct": int(probs.index(max(probs)) == outcome),
            "log_loss": -math.log(max(probs[outcome], 1e-15)),
            "brier": sum((p - int(index == outcome)) ** 2 for index, p in enumerate(probs)),
        }
        scored["1x2"].append(item)
        by_version[row.model_version]["1x2"].append(item)
        by_competition[row.competition_code]["1x2"].append(item)
        if over is not None:
            observed = int(row.final_home_score + row.final_away_score > 2)
            over_item = {
                "correct": int((over >= 0.5) == bool(observed)),
                "log_loss": -(observed * math.log(max(over, 1e-15)) + (1 - observed) * math.log(max(1 - over, 1e-15))),
                "brier": (over - observed) ** 2,
            }
            scored["over25"].append(over_item)
            by_version[row.model_version]["over25"].append(over_item)
            by_competition[row.competition_code]["over25"].append(over_item)
            calibration["over25"][min(int(over * 10), 9)].append((over, observed))
    result["markets"] = {market: _summary(scored[market]) for market in ("1x2", "over25")}
    result["by_model_version"] = {
        version: {market: _summary(items) for market, items in markets.items()}
        for version, markets in sorted(by_version.items())
    }
    result["by_competition"] = {
        competition: {market: _summary(items) for market, items in markets.items()}
        for competition, markets in sorted(by_competition.items())
    }
    result["calibration_over25"] = [
        {"bin": index, "n": len(items),
         "mean_forecast": sum(p for p, _ in items) / len(items),
         "observed_rate": sum(y for _, y in items) / len(items)}
        for index, items in enumerate(calibration["over25"]) if items
    ]
    return result


def main() -> None:
    from database import SessionLocal
    from models import PublishedPrediction

    with SessionLocal() as db:
        report = build_report(db.query(PublishedPrediction).all())
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
