"""Comprueba la fecha real de los resultados incorporados al estado de equipos."""

import argparse
import json
from datetime import date, datetime, timezone
from pathlib import Path


def inspect(base: Path = Path("data/processed"), today: date | None = None,
            max_lag_days: int = 45) -> dict:
    today = today or datetime.now(timezone.utc).date()
    state_path = base / "team_state_current.json"
    if not state_path.exists():
        state_path = base / "team_state.json"
    state = json.loads(state_path.read_text(encoding="utf-8"))
    evaluation = json.loads((base / "models/evaluation.json").read_text(encoding="utf-8"))
    match_dates = [date.fromisoformat(team["last_date"][:10]) for team in state["teams"].values()
                   if team.get("last_date")]
    latest = max(match_dates) if match_dates else None
    lag = (today - latest).days if latest else None
    return {
        "state_file": str(state_path),
        "state_refreshed_at": state.get("refreshed_at"),
        "latest_result_date": latest.isoformat() if latest else None,
        "result_lag_days": lag,
        "model_training_end": evaluation.get("date_to"),
        "model_version": evaluation.get("model_version"),
        "cold_start_teams": sum(bool(team.get("cold_start")) for team in state["teams"].values()),
        "fresh": lag is not None and 0 <= lag <= max_lag_days,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--max-lag-days", type=int, default=45)
    args = parser.parse_args()
    if args.max_lag_days < 0:
        parser.error("--max-lag-days debe ser >= 0")
    report = inspect(max_lag_days=args.max_lag_days)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if not report["fresh"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
