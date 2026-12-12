"""Convierte OpenFootball CC0 al formato histórico del ETL.

Clona https://github.com/openfootball/football.json en data/openfootball y ejecuta
este archivo desde Pronosticos-back/. Solo importa temporadas completas.
"""

import csv
import hashlib
import json
import re
import subprocess
from pathlib import Path

ROOT = Path("data")
SOURCE = ROOT / "openfootball"
LEAGUES = {
    "GB1": ("en.1.json", "Premier League", "England"),
    "ES1": ("es.1.json", "La Liga", "Spain"),
    "IT1": ("it.1.json", "Serie A", "Italy"),
    "L1": ("de.1.json", "Bundesliga", "Germany"),
    "FR1": ("fr.1.json", "Ligue 1", "France"),
}
DEFAULT_ALIASES = {
    "ES Troyes AC": "ESTAC Troyes",
    "Hull City AFC": "Hull City",
    "RC Deportivo La Coruña": "Deportivo La Coruña",
}


def stable_id(value: str) -> int:
    return int.from_bytes(hashlib.sha256(value.encode("utf-8")).digest()[:8], "big") & ((1 << 63) - 1)


def canonical_team(name: str) -> str:
    # Las variaciones de nombre que excedan sufijos deben revisarse en un alias explícito.
    name = name.strip()
    for suffix in (" FC", " CF", " SC", " AC", " AS", " SL", " SAD", " F.C.", " C.F."):
        if name.endswith(suffix):
            name = name[:-len(suffix)]
    return name.strip()


def write_csv(path: Path, fields: list[str], rows: list[dict]):
    with path.open("w", newline="", encoding="utf-8") as output:
        writer = csv.DictWriter(output, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def full_time(entry: dict):
    score = entry.get("score")
    return score.get("ft") if isinstance(score, dict) else score


def convert():
    if not SOURCE.exists():
        raise FileNotFoundError("Clona openfootball/football.json en data/openfootball")
    commit = subprocess.check_output(["git", "-C", str(SOURCE), "rev-parse", "HEAD"], text=True).strip()
    competitions = []
    teams: dict[int, dict] = {}
    games = []
    included = []
    rejected = []
    for code, (filename, name, country) in LEAGUES.items():
        competitions.append({"competition_id": code, "name": name, "country_name": country, "type": "liga"})
    for season_dir in sorted(SOURCE.iterdir()):
        if not season_dir.is_dir() or not re.fullmatch(r"20\d\d-\d\d", season_dir.name):
            continue
        for code, (filename, _, _) in LEAGUES.items():
            path = season_dir / filename
            if not path.exists():
                rejected.append(f"{season_dir.name}/{filename}: ausente")
                continue
            source_matches = json.loads(path.read_text(encoding="utf-8")).get("matches", [])
            names = {entry.get("team1") for entry in source_matches} | {entry.get("team2") for entry in source_matches}
            finished = [entry for entry in source_matches if isinstance(full_time(entry), list)]
            if not names or None in names or len(source_matches) != len(names) * (len(names) - 1) or len(finished) != len(source_matches):
                rejected.append(f"{season_dir.name}/{filename}: temporada incompleta ({len(finished)}/{len(source_matches)})")
                continue
            ordered_pairs = [(entry["team1"], entry["team2"]) for entry in source_matches]
            if len(set(ordered_pairs)) != len(ordered_pairs):
                rejected.append(f"{season_dir.name}/{filename}: partidos duplicados")
                continue
            rows = []
            for entry in source_matches:
                home, away = canonical_team(entry["team1"]), canonical_team(entry["team2"])
                score = full_time(entry)
                if len(score) != 2 or any(type(goal) is not int or goal < 0 for goal in score):
                    raise ValueError(f"Marcador inválido en {path}")
                home_id, away_id = stable_id(f"{code}:{home.casefold()}"), stable_id(f"{code}:{away.casefold()}")
                for team_id, team_name in ((home_id, home), (away_id, away)):
                    if team_id in teams and teams[team_id]["name"] != team_name:
                        raise ValueError(f"Colisión o nombre inconsistente: {team_name}")
                    teams[team_id] = {"club_id": team_id, "name": team_name, "stadium_name": "", "total_market_value": 0}
                rows.append({
                    "game_id": stable_id(f"{code}:{season_dir.name}:{entry['date']}:{home_id}:{away_id}"),
                    "competition_id": code, "season": int(season_dir.name[:4]),
                    "date": entry["date"], "time": entry.get("time", ""),
                    "home_club_id": home_id, "away_club_id": away_id,
                    "home_club_goals": score[0], "away_club_goals": score[1],
                })
            games.extend(rows)
            included.append(f"{season_dir.name}/{filename}")
    if not games:
        raise ValueError("No se encontraron temporadas completas")
    ROOT.mkdir(exist_ok=True)
    write_csv(ROOT / "competitions.csv", list(competitions[0]), competitions)
    write_csv(ROOT / "clubs.csv", list(next(iter(teams.values()))), list(teams.values()))
    write_csv(ROOT / "games.csv", list(games[0]), games)
    (ROOT / "source.json").write_text(json.dumps({
        "source": f"https://github.com/openfootball/football.json @ {commit}",
        "license": "CC0-1.0", "included": included, "rejected": rejected,
    }, indent=2, ensure_ascii=False), encoding="utf-8")
    aliases_path = ROOT / "team_aliases.json"
    if not aliases_path.exists():
        aliases_path.write_text(json.dumps(DEFAULT_ALIASES, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"commit": commit, "matches": len(games), "clubs": len(teams),
                      "included": len(included), "rejected": rejected}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    convert()
