"""Análisis narrativo con DeepSeek: bajo demanda, una vez por partido y con topes de gasto.

Reglas de coste:
- Nunca se llama al cargar listas de partidos: solo cuando un usuario con sesión
  abre el análisis de un partido concreto.
- El texto se guarda en `published_predictions.ai_analysis`; cualquier visita
  posterior (de cualquier usuario, también tras reiniciar) lo lee de la base.
- Una sola llamada a la vez por partido: peticiones simultáneas esperan a la primera.
- Topes diarios global y por usuario; al agotarse se sirve el análisis por reglas.
- Tras un fallo del proveedor se deja de llamar durante unos minutos.
- No se genera para partidos ya empezados.
"""

import logging
import os
import threading
import time
from datetime import datetime, timezone
from typing import Callable, Optional

import requests
from dotenv import load_dotenv
from sqlalchemy import func
from sqlalchemy.orm import Session

from models import PublishedPrediction

load_dotenv()
logger = logging.getLogger(__name__)

DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY", "").strip()
DEEPSEEK_BASE = os.getenv("DEEPSEEK_BASE", "https://api.deepseek.com/v1").rstrip("/")
DEEPSEEK_MODEL = os.getenv("DEEPSEEK_MODEL", "deepseek-chat")


def _int_env(name: str, default: int) -> int:
    try:
        return max(0, int(os.getenv(name, str(default))))
    except ValueError:
        return default


# Análisis nuevos por día (UTC). Leer uno ya generado no cuenta.
DAILY_LIMIT = _int_env("DEEPSEEK_DAILY_LIMIT", 200)
USER_DAILY_LIMIT = _int_env("DEEPSEEK_USER_DAILY_LIMIT", 15)
MAX_TOKENS = 320
TIMEOUT_SECONDS = 15
FAILURE_COOLDOWN_SECONDS = 120

# Instrucciones fijas en el mensaje de sistema y datos variables al final: el
# prefijo idéntico en todas las llamadas aprovecha la caché de contexto del proveedor.
SYSTEM_PROMPT = (
    "Eres un analista de fútbol. Escribes UN párrafo en español (4-5 oraciones, "
    "entre 80 y 130 palabras) que explica el pronóstico de un modelo estadístico.\n"
    "Reglas:\n"
    "- Usa solo los datos que recibes. No inventes lesiones, fichajes, títulos, "
    "rachas ni declaraciones.\n"
    "- Traduce los datos técnicos a lenguaje natural (no digas 'Elo', di 'nivel histórico').\n"
    "- Lenguaje matizado: 'parte como favorito', 'tiene ventaja', 'se espera que'. "
    "Nada de 'seguro', 'aplastante' ni 'sin complicaciones'.\n"
    "- Recuerda que son probabilidades, no certezas. No recomiendes apostar.\n"
    "- Solo el párrafo, sin títulos ni listas."
)

# Estado de proceso: suficiente para un único worker; el tope global vive en la base.
_locks_guard = threading.Lock()
_match_locks: dict[int, threading.Lock] = {}
_usage_guard = threading.Lock()
_user_usage: dict[tuple[int, str], int] = {}
_blocked_until = 0.0


def _today() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def _start_of_day() -> datetime:
    now = datetime.now(timezone.utc)
    return now.replace(hour=0, minute=0, second=0, microsecond=0)


def _as_utc(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _lock_for(match_id: int) -> threading.Lock:
    with _locks_guard:
        return _match_locks.setdefault(match_id, threading.Lock())


def _user_count(user_id: int) -> int:
    with _usage_guard:
        return _user_usage.get((user_id, _today()), 0)


def _add_user_use(user_id: int) -> None:
    today = _today()
    with _usage_guard:
        for key in [k for k in _user_usage if k[1] != today]:
            del _user_usage[key]
        _user_usage[(user_id, today)] = _user_usage.get((user_id, today), 0) + 1


def _generated_today(db: Session) -> int:
    return (
        db.query(func.count(PublishedPrediction.id))
        .filter(PublishedPrediction.ai_analysis_at >= _start_of_day())
        .scalar()
        or 0
    )


def build_user_prompt(home: str, away: str, summary: str) -> str:
    return f"Partido: {home} (local) vs {away} (visitante)\nDatos del modelo:\n{summary}"


def call_deepseek(home: str, away: str, summary: str) -> Optional[str]:
    """Una llamada al proveedor. None si falla; abre una pausa tras el fallo."""
    global _blocked_until
    try:
        resp = requests.post(
            f"{DEEPSEEK_BASE}/chat/completions",
            headers={"Authorization": f"Bearer {DEEPSEEK_API_KEY}", "Content-Type": "application/json"},
            json={
                "model": DEEPSEEK_MODEL,
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": build_user_prompt(home, away, summary)},
                ],
                "max_tokens": MAX_TOKENS,
                "temperature": 0.4,
            },
            timeout=TIMEOUT_SECONDS,
        )
        resp.raise_for_status()
        body = resp.json()
        text = body["choices"][0]["message"]["content"].strip()
        usage = body.get("usage") or {}
        logger.info(
            "[DeepSeek] %s vs %s tokens in=%s (cache hit=%s) out=%s",
            home, away, usage.get("prompt_tokens"),
            usage.get("prompt_cache_hit_tokens"), usage.get("completion_tokens"),
        )
        return text or None
    except Exception as e:  # noqa: BLE001 — cualquier fallo cae al texto por reglas
        _blocked_until = time.monotonic() + FAILURE_COOLDOWN_SECONDS
        logger.warning("[DeepSeek] Error para %s vs %s: %s", home, away, e)
        return None


def _default_summary(record: PublishedPrediction) -> str:
    import prediction_engine as prediction

    return prediction.generate_analysis(record.home_team, record.away_team, record.markets)[1]


def _default_rules(record: PublishedPrediction) -> str:
    from live_matches_service import rules_text

    return rules_text(record.home_team, record.away_team, record.markets, record.analysis)


def _payload(record: PublishedPrediction, reason: Optional[str] = None,
             rules: Optional[Callable[[PublishedPrediction], str]] = None) -> dict:
    if record.ai_analysis:
        return {
            "match_id": record.provider_match_id,
            "text": record.ai_analysis,
            "source": "ai",
            "generated_at": record.ai_analysis_at.isoformat() if record.ai_analysis_at else None,
        }
    return {
        "match_id": record.provider_match_id,
        "text": (rules(record) if rules else None) or record.analysis or "",
        "source": "rules",
        "reason": reason,
    }


def _blocking_reason(record: PublishedPrediction, user_id: int, db: Session) -> Optional[str]:
    if not DEEPSEEK_API_KEY:
        return "disabled"
    if datetime.now(timezone.utc) >= _as_utc(record.kickoff_at):
        return "started"
    if time.monotonic() < _blocked_until:
        return "unavailable"
    if _user_count(user_id) >= USER_DAILY_LIMIT:
        return "user_limit"
    if _generated_today(db) >= DAILY_LIMIT:
        return "daily_limit"
    return None


def get_stored_analysis(match_id: int, db: Session) -> Optional[dict]:
    """Solo lectura: el análisis de IA ya guardado, o None. Nunca llama al proveedor
    ni cuenta para los límites; sirve para mostrarlo al abrir el partido sin gastar."""
    record = db.query(PublishedPrediction).filter_by(
        provider="football-data.org", provider_match_id=match_id
    ).first()
    if record is None or not record.ai_analysis:
        return None
    return _payload(record)


def get_match_analysis(
    match_id: int,
    user_id: int,
    db: Session,
    caller: Callable[[str, str, str], Optional[str]] = call_deepseek,
    summarize: Callable[[PublishedPrediction], str] = _default_summary,
    rules: Callable[[PublishedPrediction], str] = _default_rules,
) -> Optional[dict]:
    """Análisis del partido; None si no hay pronóstico publicado con ese id."""

    def load() -> Optional[PublishedPrediction]:
        return db.query(PublishedPrediction).filter_by(
            provider="football-data.org", provider_match_id=match_id
        ).first()

    record = load()
    if record is None:
        return None
    if record.ai_analysis:
        return _payload(record)

    reason = _blocking_reason(record, user_id, db)
    if reason:
        return _payload(record, reason, rules)

    with _lock_for(match_id):
        db.refresh(record)  # otra petición pudo generarlo mientras esperábamos
        if record.ai_analysis:
            return _payload(record)
        reason = _blocking_reason(record, user_id, db)
        if reason:
            return _payload(record, reason, rules)

        _add_user_use(user_id)
        text = caller(record.home_team, record.away_team, summarize(record))
        if not text:
            return _payload(record, "unavailable", rules)
        record.ai_analysis = text
        record.ai_analysis_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(record)
        return _payload(record)
