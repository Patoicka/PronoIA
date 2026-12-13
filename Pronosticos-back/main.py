import logging
import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

import requests
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.routing import APIRoute
from sqlalchemy.orm import Session

import models
from api_client import (
    DEFAULT_DAYS_AHEAD,
    MAX_DAYS_AHEAD,
    clamp_days_ahead,
    fetch_upcoming_matches,
    get_fixtures_cache_info,
    get_last_fixtures_fetch_meta,
)
from database import get_db
from live_matches_service import build_live_matches
import auth
import deepseek_client
import prediction_engine as prediction
from prediction_stats import PERIODS, backtest_summary, compute_stats

load_dotenv()

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(_app: FastAPI):
    import sys
    prediction.reload_team_state()
    logger.warning(
        "[startup] main.py=%s cwd=%s python=%s team_state_equipos=%d modelos=%s",
        os.path.abspath(__file__),
        os.getcwd(),
        sys.executable,
        prediction.team_count(),
        list(prediction.models_dict.keys()),
    )
    yield


app = FastAPI(title="Pronósticos Deportivos AI - API Multi-Mercado", lifespan=lifespan)


app.include_router(auth.router)

# Orígenes separados por coma. Nunca usar "*" con credentials en producción.
_cors_raw = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173",
)
CORS_ORIGINS = [origin.strip() for origin in _cors_raw.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=[
        "X-Matches-Season",
        "X-Matches-Fetch",
        "X-Matches-Raw-Count",
        "X-Matches-Returned",
        "X-Team-State-Loaded",
        "X-Fixtures-Cache",
        "X-Fixtures-Cache-TTL",
        "X-Fixtures-Days-Ahead",
        "X-Fixtures-Upstream-Calls",
        "X-Matches-Locked",
    ],
)


@app.get("/")
def read_root():
    return {
        "status": "ok",
        "message": "API Pronósticos (FastAPI) — football-data.org",
        "docs": "/docs",
        "health": "/api/health",
        "matches_live": "/api/matches/live?league_id=140",
    }


@app.get("/api/health")
def api_health():
    prediction.reload_team_state()
    paths = sorted({r.path for r in app.routes if isinstance(r, APIRoute)})
    return {
        "main_py": os.path.abspath(__file__),
        "cwd": os.getcwd(),
        "team_state_equipos": prediction.team_count(),
        "modelos_cargados": list(prediction.models_dict.keys()),
        "model_version": prediction.MODEL_VERSION,
        "prediction_ready": prediction.is_ready(),
        "fixtures_cache": get_fixtures_cache_info(),
        "api_routes": [p for p in paths if p.startswith("/api")],
    }


@app.get("/api/matches")
def get_matches(limit: int = 10, db: Session = Depends(get_db)):
    """Histórico en PostgreSQL (ETL desde CSV). Independiente de la API externa."""
    matches = (
        db.query(models.Match)
        .filter(models.Match.home_score != None)
        .order_by(models.Match.date.desc())
        .limit(limit)
        .all()
    )
    result = []
    for m in matches:
        home = db.query(models.Team).filter(models.Team.id == m.home_team_id).first()
        away = db.query(models.Team).filter(models.Team.id == m.away_team_id).first()
        result.append(
            {
                "match_id": m.id,
                "date": m.date,
                "home_team": home.name if home else "Desconocido",
                "away_team": away.name if away else "Desconocido",
                "home_score": m.home_score,
                "away_score": m.away_score,
            }
        )
    return result


@app.get("/api/predictions/results")
def published_results(limit: int = 100, db: Session = Depends(get_db)):
    """Pronósticos inmutables con el marcador final incorporado después del partido."""
    limit = max(1, min(limit, 500))
    rows = (db.query(models.PublishedPrediction)
            .filter(models.PublishedPrediction.settled_at.isnot(None))
            .order_by(models.PublishedPrediction.kickoff_at.desc())
            .limit(limit).all())
    result = []
    for row in rows:
        scores = (row.final_home_score, row.final_away_score)
        outcome = "home" if scores[0] > scores[1] else "away" if scores[0] < scores[1] else "draw"
        predicted = max(row.markets["1x2"], key=row.markets["1x2"].get)
        result.append({
            "match_id": row.provider_match_id,
            "competition": row.competition_code,
            "home_team": row.home_team,
            "away_team": row.away_team,
            "kickoff_at": row.kickoff_at,
            "published_at": row.published_at,
            "model_version": row.model_version,
            "markets": row.markets,
            "home_score": scores[0], "away_score": scores[1],
            "outcome": outcome, "pick": predicted, "correct": predicted == outcome,
        })
    return result


@app.get("/api/predictions/stats")
def prediction_stats(period: str = "30d", db: Session = Depends(get_db)):
    """Aciertos reales del pronóstico 1X2 publicado antes del partido."""
    if period not in PERIODS:
        raise HTTPException(status_code=400, detail="Periodo inválido")
    return compute_stats(db, period)


@app.get("/api/model/backtest")
def model_backtest():
    """Acierto 1X2 del modelo en partidos históricos que no usó para entrenar."""
    summary = backtest_summary(prediction.EVALUATION)
    if summary is None:
        raise HTTPException(status_code=404, detail="No hay evaluación del modelo")
    return summary


@app.get("/api/predict/{match_id}")
def predict_match(match_id: int, db: Session = Depends(get_db)):
    """La predicción retroactiva usaría información posterior al partido."""
    raise HTTPException(status_code=410, detail="Consulta /api/predictions/results para pronósticos publicados antes del partido")


@app.get("/api/matches/live")
def get_live_matches(response: Response, league_id: int = 140,
                     days_ahead: int = DEFAULT_DAYS_AHEAD,
                     include_odds: bool = True,
                     user: models.User | None = Depends(auth.get_optional_user)):
    # La respuesta cambia según haya sesión: que ningún caché intermedio la comparta.
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["Vary"] = "Authorization"
    return build_live_matches(response, league_id, days_ahead, include_odds,
                              unlocked=user is not None)


@app.get("/api/matches/{match_id}/analysis")
def match_analysis(match_id: int, db: Session = Depends(get_db),
                   user: models.User = Depends(auth.get_current_user)):
    """Análisis narrativo con IA, solo con sesión. Se genera una vez por partido."""
    result = deepseek_client.get_match_analysis(match_id, user.id, db)
    if result is None:
        raise HTTPException(status_code=404, detail="No hay pronóstico publicado para este partido")
    return result


@app.get("/api/debug/matches-live")
def debug_matches_live(league_id: int = 140, days_ahead: int = DEFAULT_DAYS_AHEAD):
    """Diagnóstico: muestra qué devolvería el path cacheado (1 call upstream en miss)."""
    from api_client import LEAGUE_ID_TO_CODE, UPCOMING_STATUSES, _headers, FOOTBALL_DATA_BASE

    days_ahead = clamp_days_ahead(days_ahead)
    code = LEAGUE_ID_TO_CODE.get(league_id)
    now = datetime.now(timezone.utc)
    date_from = now.strftime("%Y-%m-%d")
    date_to = (now + timedelta(days=days_ahead)).strftime("%Y-%m-%d")

    sample = []
    errors = []
    upstream_calls = 0

    url = f"{FOOTBALL_DATA_BASE}/competitions/{code}/matches"
    params = {"dateFrom": date_from, "dateTo": date_to}
    try:
        resp = requests.get(url, headers=_headers(), params=params, timeout=20)
        upstream_calls = 1
        resp.raise_for_status()
        matches = [
            m for m in resp.json().get("matches", [])
            if m.get("status") in UPCOMING_STATUSES
        ]
        for m in matches[:10]:
            sample.append(
                {
                    "id": m.get("id"),
                    "status": m.get("status"),
                    "matchday": m.get("matchday"),
                    "utcDate": m.get("utcDate"),
                    "home": (m.get("homeTeam") or {}).get("name"),
                    "away": (m.get("awayTeam") or {}).get("name"),
                }
            )
    except Exception as e:
        errors.append({"error": str(e)})

    # También ejercita la caché de producto (HIT en segunda llamada al debug+live)
    cached_preview = fetch_upcoming_matches(league_id, days_ahead)
    fetch_meta = get_last_fixtures_fetch_meta()

    return {
        "competition_code": code,
        "league_id": league_id,
        "date_from": date_from,
        "date_to": date_to,
        "days_ahead": days_ahead,
        "max_days_ahead": MAX_DAYS_AHEAD,
        "upstream_calls_debug": upstream_calls,
        "fixtures_fetch_meta": fetch_meta,
        "cached_match_count": len(cached_preview),
        "team_state_equipos": prediction.team_count(),
        "modelos_cargados": list(prediction.models_dict.keys()),
        "sample_matches": sample[:10],
        "errors": errors,
        "fixtures_cache": get_fixtures_cache_info(),
    }
