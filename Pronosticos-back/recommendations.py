"""Sugerencias basadas solo en probabilidades del modelo y cuotas observadas."""

import math
from datetime import datetime, timezone

MIN_ODD = 1.30
MIN_VALUE_EV = 0.03
MIN_GOOD_PROBABILITY = 55
PRIMARY_STRATEGY_CUTOFF = datetime(2026, 12, 15, 0, 29, tzinfo=timezone.utc)


def _category(probability: float, ev: float) -> str:
    if ev >= MIN_VALUE_EV:
        return "value"
    if probability >= 70:
        return "high_confidence"
    if probability >= 55:
        return "medium_confidence"
    return "risky"


def _primary_key(row: dict) -> tuple:
    """Prioriza acierto probable; el valor desempata, pero no eleva cuotas remotas."""
    return (
        row["probability"] < MIN_GOOD_PROBABILITY,
        -row["probability"],
        -row["ev"],
        row["market"],
    )


def uses_legacy_primary(kickoff_at: datetime) -> bool:
    """Mantiene estable la elección de partidos anteriores al cambio de regla."""
    if kickoff_at.tzinfo is None:
        kickoff_at = kickoff_at.replace(tzinfo=timezone.utc)
    return kickoff_at < PRIMARY_STRATEGY_CUTOFF


def _legacy_key(row: dict) -> tuple:
    return (
        row["category"] != "value",
        -row["ev"] if row["category"] == "value" else -row["probability"],
        -row["probability"], row["market"],
    )


def select_recommendations(markets: dict, x12: dict | None, totals: dict,
                           alternates: dict | None = None) -> list[dict]:
    """Devuelve opciones con cuota real >= 1.30, ordenadas por valor o probabilidad.

    Sin cuota observada no hay sugerencia. Doble oportunidad requiere su propia
    cuota; sumar probabilidades 1X2 no crea una cuota real.
    """
    candidates: list[dict] = []

    def add(market: str, label: str, probability: object, odd: object, bookmaker: str) -> None:
        try:
            p, price = float(probability), float(odd)
        except (TypeError, ValueError):
            return
        if not (math.isfinite(p) and 0 <= p <= 100 and math.isfinite(price) and price >= MIN_ODD):
            return
        ev = p / 100 * price - 1
        candidates.append({
            "market": market, "label": label, "probability": round(p, 2),
            "odd": round(price, 2), "ev": round(ev, 4),
            "category": _category(p, ev), "bookmaker": bookmaker,
        })

    outcome = markets.get("1x2") or {}
    if x12:
        bookmaker = str(x12.get("bookmaker") or "")
        for market, label, odds_key in (("home", "Local", "home_odd"),
                                        ("draw", "Empate", "draw_odd"),
                                        ("away", "Visita", "away_odd")):
            add(market, label, outcome.get(market), x12.get(odds_key), bookmaker)
    bookmaker = str(totals.get("bookmaker") or "")
    add("over25", "Más de 2.5 goles", markets.get("over25"), totals.get("odd_over25"), bookmaker)
    add("under35", "Menos de 3.5 goles", markets.get("under35"), totals.get("odd_under35"), bookmaker)
    if alternates:
        add("dc_1x", "Local o empate", markets.get("dc_1x"),
            alternates.get("dc_1x_odd"), str(alternates.get("dc_1x_bookmaker") or ""))
        add("dc_x2", "Empate o visita", markets.get("dc_x2"),
            alternates.get("dc_x2_odd"), str(alternates.get("dc_x2_bookmaker") or ""))
        add("under35", "Menos de 3.5 goles", markets.get("under35"),
            alternates.get("under35_odd"), str(alternates.get("under35_bookmaker") or ""))

    candidates.sort(key=_primary_key)
    for index, candidate in enumerate(candidates):
        candidate["primary"] = index == 0
    return candidates


def rank_recommendations(base: list[dict] | None, alternates: list[dict] | None,
                         *, legacy_primary: bool = False) -> list[dict]:
    """Elige la opción principal entre capturas inmutables de distintos mercados."""
    by_market: dict[str, dict] = {}
    for option in (base or []) + (alternates or []):
        current = by_market.get(option["market"])
        if current is None or option["ev"] > current["ev"]:
            by_market[option["market"]] = option
    ranked = sorted(by_market.values(), key=_legacy_key if legacy_primary else _primary_key)
    return [{**option, "primary": index == 0} for index, option in enumerate(ranked)]
