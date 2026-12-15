"""Métricas de pronósticos publicados antes del partido y ya liquidados."""

import json
import math
from collections import defaultdict
from datetime import datetime, timezone

from recommendations import rank_recommendations, uses_legacy_primary


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _probabilities(markets: dict) -> tuple[list[float], dict[str, float]]:
    outcome = markets["1x2"]
    probabilities = [float(outcome[key]) / 100 for key in ("home", "draw", "away")]
    if not all(math.isfinite(p) and 0 <= p <= 1 for p in probabilities):
        raise ValueError("Probabilidades 1X2 fuera de rango")
    if abs(sum(probabilities) - 1) > 0.002:
        raise ValueError("Probabilidades 1X2 no suman 100 %")
    binary = {}
    for market in ("over25", "under35"):
        value = markets.get(market)
        if value is None:
            continue
        probability = float(value) / 100
        if not math.isfinite(probability) or not 0 <= probability <= 1:
            raise ValueError(f"Probabilidad {market} fuera de rango")
        binary[market] = probability
    return probabilities, binary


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


def _selection_summary(items: list[dict]) -> dict:
    if not items:
        return {"n": 0, "wins": 0, "hit_rate": None, "roi_per_unit": None, "mean_estimated_ev": None}
    n = len(items)
    return {"n": n, "wins": sum(item["won"] for item in items),
            "hit_rate": sum(item["won"] for item in items) / n,
            "roi_per_unit": sum(item["return"] for item in items) / n,
            "mean_estimated_ev": sum(item["ev"] for item in items) / n}


def _selection_won(market: str, home: int, away: int) -> bool:
    return {
        "home": home > away, "draw": home == away, "away": home < away,
        "over25": home + away > 2, "under35": home + away < 4,
        "dc_1x": home >= away, "dc_x2": away >= home,
    }[market]


def build_report(rows, now: datetime | None = None) -> dict:
    """Excluye publicaciones tardías y datos inválidos de las métricas."""
    now = _utc(now or datetime.now(timezone.utc))
    result = {"total": 0, "pending": 0, "overdue": 0, "late": 0,
              "late_supplemental": 0, "invalid": 0}
    scored: dict[str, list[dict]] = defaultdict(list)
    by_version: dict[str, dict[str, list[dict]]] = defaultdict(lambda: defaultdict(list))
    by_competition: dict[str, dict[str, list[dict]]] = defaultdict(lambda: defaultdict(list))
    calibration: dict[str, list[list[float]]] = defaultdict(lambda: [[] for _ in range(10)])
    selections: list[dict] = []
    selections_by_market: dict[str, list[dict]] = defaultdict(list)
    selections_by_category: dict[str, list[dict]] = defaultdict(list)
    primary_selections: list[dict] = []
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
            probs, binary = _probabilities(row.markets)
            supplemental = getattr(row, "supplemental_markets", None) or {}
            supplemental_at = getattr(row, "supplemental_published_at", None)
            if "under35" not in binary and "under35" in supplemental and supplemental_at:
                if _utc(supplemental_at) < _utc(row.kickoff_at):
                    _, extra = _probabilities({"1x2": row.markets["1x2"], **supplemental})
                    binary.update(extra)
                else:
                    result["late_supplemental"] += 1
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
        for market, probability in binary.items():
            observed = int(row.final_home_score + row.final_away_score > 2) if market == "over25" else int(row.final_home_score + row.final_away_score < 4)
            item = {
                "correct": int((probability >= 0.5) == bool(observed)),
                "log_loss": -(observed * math.log(max(probability, 1e-15)) + (1 - observed) * math.log(max(1 - probability, 1e-15))),
                "brier": (probability - observed) ** 2,
            }
            scored[market].append(item)
            version = (getattr(row, "supplemental_model_version", None) or row.model_version
                       if market == "under35" and market in supplemental else row.model_version)
            by_version[version][market].append(item)
            by_competition[row.competition_code][market].append(item)
            calibration[market][min(int(probability * 10), 9)].append((probability, observed))
        base = (getattr(row, "recommendations", None) or []) if (
            getattr(row, "recommendations_at", None) and
            _utc(row.recommendations_at) < _utc(row.kickoff_at)) else []
        alternatives = (getattr(row, "alternate_recommendations", None) or []) if (
            getattr(row, "alternate_recommendations_at", None) and
            _utc(row.alternate_recommendations_at) < _utc(row.kickoff_at)) else []
        for option in rank_recommendations(base, alternatives,
                                           legacy_primary=uses_legacy_primary(row.kickoff_at)):
            try:
                probability = float(option["probability"])
                odd = float(option["odd"])
                market = option["market"]
                if not (math.isfinite(probability) and 0 <= probability <= 100
                        and math.isfinite(odd) and odd >= 1.30):
                    continue
                won = _selection_won(market, row.final_home_score, row.final_away_score)
            except (KeyError, TypeError, ValueError):
                continue
            scored_option = {"won": int(won), "return": odd - 1 if won else -1,
                             "ev": probability / 100 * odd - 1}
            selections.append(scored_option)
            selections_by_market[market].append(scored_option)
            selections_by_category[option["category"]].append(scored_option)
            if option["primary"]:
                primary_selections.append(scored_option)
    result["markets"] = {market: _summary(scored[market]) for market in ("1x2", "over25", "under35")}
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
    result["calibration_under35"] = [
        {"bin": index, "n": len(items),
         "mean_forecast": sum(p for p, _ in items) / len(items),
         "observed_rate": sum(y for _, y in items) / len(items)}
        for index, items in enumerate(calibration["under35"]) if items
    ]
    result["recommendations"] = {
        "all_options": _selection_summary(selections),
        "primary": _selection_summary(primary_selections),
        "by_market": {key: _selection_summary(items) for key, items in sorted(selections_by_market.items())},
        "by_category": {key: _selection_summary(items) for key, items in sorted(selections_by_category.items())},
    }
    return result


def main() -> None:
    from database import SessionLocal
    from models import PublishedPrediction

    with SessionLocal() as db:
        report = build_report(db.query(PublishedPrediction).all())
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
