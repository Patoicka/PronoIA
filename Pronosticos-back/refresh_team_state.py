"""Reconstruye el estado reciente desde resultados finales del proveedor.

Se ejecuta después de sync_results.py. Nunca edita el estado base del entrenamiento.
"""

import json
import logging
import os
from datetime import datetime
from pathlib import Path

import requests

from api_client import FOOTBALL_DATA_BASE
from import_openfootball import LEAGUES, SOURCE, full_time

logger = logging.getLogger(__name__)
BASE = Path("data/processed/team_state.json")
CURRENT = Path("data/processed/team_state_current.json")
COMPETITIONS = ("PL", "PD", "SA", "BL1", "FL1")
ALIASES = Path("data/team_aliases.json")


def normalized(name: str) -> str:
    for suffix in (" FC", " CF", " SC", " AC", " AS", " SL", " SAD", " F.C.", " C.F."):
        if name.endswith(suffix):
            name = name[:-len(suffix)]
    return name.strip().lower()


def refresh(matches: list[dict] | None = None) -> dict:
    token = os.getenv("FOOTBALL_DATA_TOKEN", "")
    if not BASE.exists() or not (matches is not None or token or SOURCE.exists()):
        raise RuntimeError("Se requiere team_state.json y FOOTBALL_DATA_TOKEN u OpenFootball local")
    state = json.loads(BASE.read_text(encoding="utf-8"))
    aliases = json.loads(ALIASES.read_text(encoding="utf-8")) if ALIASES.exists() else {}
    teams = state["teams"]
    h2h = state["h2h"]
    if matches is None and token:
        matches = []
        for code in COMPETITIONS:
            response = requests.get(
                f"{FOOTBALL_DATA_BASE}/competitions/{code}/matches",
                headers={"X-Auth-Token": token}, params={"status": "FINISHED"}, timeout=20,
            )
            response.raise_for_status()
            matches.extend(response.json().get("matches", []))
    elif matches is None:
        matches = []
        current_season = max(path for path in SOURCE.iterdir() if path.is_dir() and path.name[:4].isdigit() and "-" in path.name)
        for filename, _, _ in LEAGUES.values():
            path = current_season / filename
            if not path.exists():
                continue
            for entry in json.loads(path.read_text(encoding="utf-8")).get("matches", []):
                score = full_time(entry)
                if isinstance(score, list) and len(score) == 2 and all(type(value) is int for value in score):
                    matches.append({
                        "utcDate": entry["date"], "id": 0,
                        "homeTeam": {"name": entry["team1"]},
                        "awayTeam": {"name": entry["team2"]},
                        "score": {"fullTime": {"home": score[0], "away": score[1]}},
                    })
    applied = 0
    skipped = 0
    unmapped: dict[str, str] = {}
    for match in sorted(matches, key=lambda item: (item.get("utcDate", ""), item.get("id", 0))):
        home_raw = (match.get("homeTeam") or {}).get("name", "")
        away_raw = (match.get("awayTeam") or {}).get("name", "")
        home_key = normalized(aliases.get(home_raw, home_raw))
        away_key = normalized(aliases.get(away_raw, away_raw))
        score = (match.get("score") or {}).get("fullTime") or {}
        home_goals, away_goals = score.get("home"), score.get("away")
        match_day = (match.get("utcDate") or "")[:10]
        if home_goals is None or away_goals is None or not match_day:
            skipped += 1
            continue
        for key, raw_name in ((home_key, home_raw), (away_key, away_raw)):
            if key not in teams:
                teams[key] = {"original_name": raw_name, "elo": 1500.0,
                              "last_date": None, "points": [], "gs": [], "gc": [],
                              "cold_start": True}
                unmapped[raw_name] = key
        home, away = teams[home_key], teams[away_key]
        if (home.get("last_date") or "") >= match_day or (away.get("last_date") or "") >= match_day:
            continue
        expected_home = 1 / (1 + 10 ** ((away["elo"] - home["elo"] - 65) / 400))
        actual_home = 1 if home_goals > away_goals else 0.5 if home_goals == away_goals else 0
        difference = abs(home_goals - away_goals)
        multiplier = 1 if difference <= 1 else 1.5 if difference == 2 else (11 + difference) / 8
        home["elo"] += 20 * multiplier * (actual_home - expected_home)
        away["elo"] += 20 * multiplier * ((1 - actual_home) - (1 - expected_home))
        home["last_date"] = away["last_date"] = match_day
        for team, points, goals_for, goals_against in (
            (home, 3 if actual_home == 1 else 1 if actual_home == 0.5 else 0, home_goals, away_goals),
            (away, 3 if actual_home == 0 else 1 if actual_home == 0.5 else 0, away_goals, home_goals),
        ):
            team["points"] = (team["points"] + [points])[-10:]
            team["gs"] = (team["gs"] + [goals_for])[-10:]
            team["gc"] = (team["gc"] + [goals_against])[-10:]
            if len(team["points"]) >= 5:
                team["cold_start"] = False
        history_key = "||".join(sorted((home_key, away_key)))
        winner = home_key if actual_home == 1 else away_key if actual_home == 0 else "draw"
        h2h[history_key] = (h2h.get(history_key, []) + [winner])[-10:]
        applied += 1
    state["refreshed_at"] = datetime.now().astimezone().isoformat()
    state["provider_matches_applied"] = applied
    temp = CURRENT.with_suffix(".tmp")
    temp.write_text(json.dumps(state, ensure_ascii=False), encoding="utf-8")
    temp.replace(CURRENT)
    return {"applied": applied, "skipped_invalid": skipped,
            "cold_start_teams": sorted(name for name, key in unmapped.items() if teams[key].get("cold_start"))}


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    print(refresh())
