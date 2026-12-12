"""Contrato de variables compartido por entrenamiento e inferencia."""

from datetime import date

FEATURE_COLS = [
    "home_elo", "away_elo", "elo_diff", "home_rest_days", "away_rest_days",
    "home_form", "away_form", "home_gs_avg", "away_gs_avg",
    "home_gc_avg", "away_gc_avg", "h2h_home_win_rate",
]
HOME_ADVANTAGE = 65


def recent_average(values: list, default: float) -> float:
    recent = values[-5:]
    return sum(recent) / len(recent) if recent else default


def rest_days(last_date: date | str | None, match_date: date) -> int:
    if not last_date:
        return 14
    previous = date.fromisoformat(last_date[:10]) if isinstance(last_date, str) else last_date
    if hasattr(previous, "date"):
        previous = previous.date()
    if hasattr(match_date, "date"):
        match_date = match_date.date()
    return min(14, max(0, (match_date - previous).days))


def match_features(home: dict, away: dict, match_date: date, h2h_home_win_rate: float) -> dict:
    return {
        "home_elo": home["elo"], "away_elo": away["elo"],
        "elo_diff": home["elo"] + HOME_ADVANTAGE - away["elo"],
        "home_rest_days": rest_days(home.get("last_date"), match_date),
        "away_rest_days": rest_days(away.get("last_date"), match_date),
        "home_form": recent_average(home.get("points", []), 1.0),
        "away_form": recent_average(away.get("points", []), 1.0),
        "home_gs_avg": recent_average(home.get("gs", []), 1.0),
        "away_gs_avg": recent_average(away.get("gs", []), 1.0),
        "home_gc_avg": recent_average(home.get("gc", []), 1.0),
        "away_gc_avg": recent_average(away.get("gc", []), 1.0),
        "h2h_home_win_rate": h2h_home_win_rate,
    }
