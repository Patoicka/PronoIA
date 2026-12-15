"""Sincroniza finales, refresca equipos y conserva un informe prospectivo.

Diseñado para un programador externo: devuelve error si falla cualquier paso.
Ejecutar con el Python del backend; usa su .env y guarda los informes en data/.
"""

import json
import os
from datetime import datetime, timezone
from pathlib import Path


def main() -> None:
    root = Path(__file__).resolve().parent
    os.chdir(root)

    from database import SessionLocal
    from models import PublishedPrediction
    from prospective_report import build_report
    from refresh_team_state import COMPETITIONS, refresh
    from sync_results import fetch_finished_matches, sync_finished

    finished = fetch_finished_matches(COMPETITIONS)
    counts = sync_finished(finished)
    state = refresh([match for matches in finished.values() for match in matches])
    with SessionLocal() as db:
        report = build_report(db.query(PublishedPrediction).all())

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    output = root / "data" / "processed" / "operations"
    output.mkdir(parents=True, exist_ok=True)
    target = output / f"prospective-{stamp}.json"
    target.write_text(json.dumps({"sync": counts, "team_state": state,
                                  "report": report}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"report_file": str(target), "sync": counts,
                      "team_state": state, "evaluated": report["markets"]["1x2"]["n"],
                      "late": report["late"], "invalid": report["invalid"]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
