"""Carga de modelos, estado de equipos e inferencia prepartido."""

import hashlib
import json
import logging
import os
from datetime import datetime, timezone
from functools import lru_cache

import joblib
import numpy as np

from feature_contract import FEATURE_COLS, match_features

logger = logging.getLogger(__name__)

# Carga de modelos ML
# ---------------------------------------------------------------------------
models_dict: dict = {}
_evaluation_path = "data/processed/models/evaluation.json"
try:
    with open(_evaluation_path, encoding="utf-8") as _evaluation_file:
        _evaluation = json.load(_evaluation_file)
        MODEL_VERSION = _evaluation.get("model_version", "unknown")
except (OSError, ValueError):
    _evaluation = {}
    MODEL_VERSION = "unknown"
EVALUATION: dict = _evaluation
for _name in ["1x2", "over25", "under35"]:
    _path = f"data/processed/models/model_{_name}.pkl"
    if os.path.exists(_path):
        expected_hash = _evaluation.get("model_files", {}).get(_name)
        with open(_path, "rb") as model_file:
            actual_hash = hashlib.file_digest(model_file, "sha256").hexdigest()
        if expected_hash and actual_hash == expected_hash:
            models_dict[_name] = joblib.load(_path)
        else:
            logger.error("Modelo %s no coincide con evaluation.json", _name)
    else:
        logger.warning("Modelo %s no encontrado en %s", _name, _path)


# ---------------------------------------------------------------------------
# Estado de equipos (Elo + rachas, persistido por feature_engineering.py)
# ---------------------------------------------------------------------------
_TEAM_STATE_PATH = "data/processed/team_state.json"
_CURRENT_TEAM_STATE_PATH = "data/processed/team_state_current.json"
_team_state: dict = {}   # {"normalized_name": { elo, last_date, points, gs, gc }}
_h2h_state: dict = {}    # {"name1||name2": [winner_name, ...]}
_team_state_mtime: float = 0.0

if os.path.exists(_TEAM_STATE_PATH):
    with open(_TEAM_STATE_PATH, encoding="utf-8") as _f:
        _raw_state = json.load(_f)
        _team_state = _raw_state.get("teams", {})
        _h2h_state = _raw_state.get("h2h", {})
    logger.warning("[startup] team_state cargado: %d equipos", len(_team_state))
else:
    logger.warning(
        "[startup] team_state.json no encontrado — se usarán features neutras. "
        "Ejecuta feature_engineering.py tras el ETL para activar predicciones reales."
    )


def reload_team_state() -> None:
    """Recarga el estado reconstruido al cambiar el archivo, sin reiniciar FastAPI."""
    global _team_state, _h2h_state, _team_state_mtime
    current_mtime = os.path.getmtime(_CURRENT_TEAM_STATE_PATH) if os.path.exists(_CURRENT_TEAM_STATE_PATH) else 0
    base_mtime = os.path.getmtime(_TEAM_STATE_PATH) if os.path.exists(_TEAM_STATE_PATH) else 0
    path = _CURRENT_TEAM_STATE_PATH if current_mtime > base_mtime else _TEAM_STATE_PATH
    if not os.path.exists(path):
        return
    mtime = os.path.getmtime(path)
    if mtime <= _team_state_mtime:
        return
    with open(path, encoding="utf-8") as state_file:
        state = json.load(state_file)
    _team_state = state.get("teams", {})
    _h2h_state = state.get("h2h", {})
    _team_state_mtime = mtime


@lru_cache(maxsize=4096)
def _normalize_name(name: str) -> str:
    alias_path = "data/team_aliases.json"
    if os.path.exists(alias_path):
        with open(alias_path, encoding="utf-8") as aliases_file:
            name = json.load(aliases_file).get(name, name)
    for suffix in [" FC", " CF", " SC", " AC", " AS", " SL", " SAD", " F.C.", " C.F."]:
        if name.endswith(suffix):
            name = name[: -len(suffix)]
    return name.strip().lower()


# ---------------------------------------------------------------------------
def find_team(query: str) -> dict | None:
    """Busca un club por identidad exacta o alias revisado."""
    reload_team_state()
    key = _normalize_name(query)
    return _team_state.get(key)


def compute_features(home_name: str, away_name: str, match_date=None) -> np.ndarray:
    """Calcula el vector de variables prepartido."""
    home = find_team(home_name)
    away = find_team(away_name)

    if not home or not away:
        raise ValueError(f"Estado histórico no disponible: {home_name} / {away_name}")

    # H2H
    names = sorted([_normalize_name(home_name), _normalize_name(away_name)])
    history = _h2h_state.get("||".join(names), [])
    if history:
        norm_home = _normalize_name(home_name)
        h2h_rate = sum(1 for w in history[-5:] if w == norm_home) / min(len(history), 5)
    else:
        h2h_rate = 0.33

    if isinstance(match_date, str):
        match_date = datetime.fromisoformat(match_date.replace("Z", "+00:00")).date()
    match_date = match_date or datetime.now(timezone.utc).date()
    values = match_features(home, away, match_date, h2h_rate)
    return np.array([[values[name] for name in FEATURE_COLS]])


def generate_analysis(home_name: str, away_name: str, markets: dict) -> tuple[str, str]:
    """Devuelve (rule_based_text, data_summary_para_llm)."""
    home = find_team(home_name)
    away = find_team(away_name)

    x12    = markets.get("1x2", {})
    h_pct  = x12.get("home", 33.33)
    d_pct  = x12.get("draw", 33.33)
    a_pct  = x12.get("away", 33.33)
    over25 = markets.get("over25", 50.0)
    btts   = markets.get("btts")

    lines: list[str] = []

    top = max(h_pct, d_pct, a_pct)
    if top == h_pct and h_pct > 42:
        lines.append(f"{home_name} parte como favorito con un {h_pct:.0f}% de probabilidad de victoria.")
    elif top == a_pct and a_pct > 42:
        lines.append(f"{away_name} llega como favorito con un {a_pct:.0f}% de probabilidad de victoria.")
    else:
        lines.append(f"Duelo muy igualado: {home_name} {h_pct:.0f}% · Empate {d_pct:.0f}% · {away_name} {a_pct:.0f}%.")

    def goals_line() -> str:
        if over25 > 65:
            return f"Se esperan goles: {over25:.0f}% de probabilidad de más de 2.5."
        if over25 < 35:
            return f"Partido cerrado esperado ({over25:.0f}% de +2.5 goles)."
        return f"La probabilidad de que haya 3 goles o más es del {over25:.0f}%."

    if not home or not away:
        lines.append(goals_line())
        rule_text = " ".join(lines)
        summary   = f"Probabilidades: {home_name} {h_pct:.0f}%, Empate {d_pct:.0f}%, {away_name} {a_pct:.0f}%. Datos históricos no disponibles."
        return rule_text, summary

    def avg5(lst: list, default: float) -> float:
        r = lst[-5:]
        return sum(r) / len(r) if r else default

    home_elo  = home["elo"]
    away_elo  = away["elo"]
    elo_diff  = abs(home_elo - away_elo)
    home_form = avg5(home.get("points", []), 1.0)
    away_form = avg5(away.get("points", []), 1.0)
    home_gs   = avg5(home.get("gs",     []), 1.3)
    away_gs   = avg5(away.get("gs",     []), 1.3)
    home_gc   = avg5(home.get("gc",     []), 1.3)
    away_gc   = avg5(away.get("gc",     []), 1.3)

    stronger = home_name if home_elo >= away_elo else away_name
    weaker   = away_name if home_elo >= away_elo else home_name
    if elo_diff > 250:
        lines.append(
            f"La diferencia de jerarquía histórica es notable: {stronger} ({max(home_elo, away_elo):.0f}) "
            f"supera en {elo_diff:.0f} puntos a {weaker} ({min(home_elo, away_elo):.0f})."
        )
    elif elo_diff > 80:
        lines.append(f"{stronger} llega con ventaja histórica ({max(home_elo, away_elo):.0f} vs {min(home_elo, away_elo):.0f}).")
    else:
        lines.append(f"Nivel histórico similar entre ambos ({home_elo:.0f} vs {away_elo:.0f}).")

    if home_form > away_form + 0.4:
        lines.append(f"{home_name} llega en mejor forma ({home_form:.1f} pts/partido vs {away_form:.1f} de {away_name}).")
    elif away_form > home_form + 0.4:
        lines.append(f"{away_name} llega en mejor momento ({away_form:.1f} pts/partido vs {home_form:.1f} de {home_name}).")
    else:
        lines.append(
            f"Llegan con una forma parecida: {home_form:.1f} pts/partido {home_name} y {away_form:.1f} {away_name}."
        )

    goal_lines_before = len(lines)

    if home_gs > 2.1:
        lines.append(f"{home_name} promedia {home_gs:.1f} goles por partido en ataque.")
    if away_gc > 1.9:
        lines.append(f"{away_name} ha concedido {away_gc:.1f} goles por encuentro en defensa.")
    elif home_gc < 0.9:
        lines.append(f"{home_name} llega con una defensa sólida: {home_gc:.1f} goles encajados por partido.")
    if len(lines) == goal_lines_before:
        # Sin rasgos llamativos: el resumen de goles evita textos de una sola línea.
        lines.append(
            f"En goles, {home_name} anota {home_gs:.1f} y encaja {home_gc:.1f} por partido; "
            f"{away_name} anota {away_gs:.1f} y encaja {away_gc:.1f}."
        )

    key_names = sorted([_normalize_name(home_name), _normalize_name(away_name)])
    history   = _h2h_state.get("||".join(key_names), [])
    h2h_line  = ""
    if len(history) >= 3:
        norm_home = _normalize_name(home_name)
        last5     = history[-5:]
        home_wins = sum(1 for w in last5 if w == norm_home)
        away_wins = sum(1 for w in last5 if w != norm_home and w != "draw")
        total_h2h = len(last5)
        if home_wins >= 4:
            h2h_line = f"{home_name} domina el historial: {home_wins} victorias en los últimos {total_h2h} cruces."
        elif away_wins >= 4:
            h2h_line = f"El historial favorece a {away_name}: {away_wins} victorias en los últimos {total_h2h} cruces."
        elif home_wins == away_wins:
            h2h_line = f"Historial directo muy parejo: {home_wins}V–{away_wins}V en los últimos {total_h2h} partidos."
        if h2h_line:
            lines.append(h2h_line)

    lines.append(goals_line())
    if btts is not None and btts > 62:
        lines.append(f"Ambos equipos tienen alta probabilidad de marcar ({btts:.0f}% BTTS).")

    rule_text = " ".join(lines)

    # Data summary estructurado para enviar al LLM
    summary = (
        f"Probabilidades modelo: {home_name} {h_pct:.0f}% · Empate {d_pct:.0f}% · {away_name} {a_pct:.0f}%\n"
        f"Nivel histórico (Elo): {home_name} {home_elo:.0f} vs {away_name} {away_elo:.0f} (diferencia {elo_diff:.0f})\n"
        f"Forma reciente (pts/partido): {home_name} {home_form:.1f} vs {away_name} {away_form:.1f}\n"
        f"Goles anotados/encajados promedio: {home_name} anota {home_gs:.1f} y encaja {home_gc:.1f} · "
        f"{away_name} anota {away_gs:.1f} y encaja {away_gc:.1f}\n"
        f"Mercados: +2.5 goles {over25:.0f}%"
    )
    if h2h_line:
        summary += f"\nH2H: {h2h_line}"

    return rule_text, summary


# Competiciones de selecciones sin backtest propio
UNVALIDATED_NATIONAL_COMPETITIONS = {"WC", "EC", "CA", "WCQ", "EURO", "AFCON", "ACN", "GC", "CONC"}


def predict_markets(features: np.ndarray) -> dict:
    """Aplica los dos modelos publicados y devuelve el diccionario de mercados."""
    if MODEL_VERSION == "unknown" or not all(name in models_dict for name in ("1x2", "over25")):
        return {}

    probs_1x2 = models_dict["1x2"].predict_proba(features)[0]
    markets = {
        "1x2": {
            "home": round(float(probs_1x2[0]) * 100, 2),
            "draw": round(float(probs_1x2[1]) * 100, 2),
            "away": round(float(probs_1x2[2]) * 100, 2),
        }
    }
    for mkt in ["over25", "under35"]:
        if mkt in models_dict:
            p = models_dict[mkt].predict_proba(features)[0]
            markets[mkt] = round(float(p[1]) * 100, 2)
    markets["dc_1x"] = round(markets["1x2"]["home"] + markets["1x2"]["draw"], 2)
    markets["dc_x2"] = round(markets["1x2"]["away"] + markets["1x2"]["draw"], 2)

    return markets


def team_count() -> int:
    reload_team_state()
    return len(_team_state)


def is_ready() -> bool:
    return MODEL_VERSION != "unknown" and all(
        name in models_dict for name in ("1x2", "over25")
    ) and team_count() > 0
