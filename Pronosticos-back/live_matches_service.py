"""Consulta fixtures y compone pronósticos publicados con cuotas opcionales."""

import logging
from datetime import datetime, timedelta, timezone

from fastapi import Response
from api_client import (DEFAULT_DAYS_AHEAD, LEAGUE_ID_TO_CODE, clamp_days_ahead,
                        fetch_upcoming_matches, get_last_fixtures_fetch_meta,
                        get_total_rounds, normalize_match)
from odds_client import (fetch_event_alternates, fetch_sport_odds, find_match_odds,
                         extract_event_alternates, get_all_markets_from_odds, SPORT_KEY_MAP)
from published_predictions import (get_or_publish, publish_alternate_recommendations,
                                   publish_recommendations, publish_under35)
from recommendations import rank_recommendations, select_recommendations
import prediction_engine as prediction

logger = logging.getLogger(__name__)

# Pronósticos visibles sin sesión por liga: los partidos más próximos.
FREE_PICKS_PER_LEAGUE = 3

# Campos que revelan el pronóstico; sin sesión se vacían fuera de los gratuitos.
_LOCKED_FIELDS = ("markets", "ext_markets", "analysis", "recommendations")


def lock_beyond_free(matches: list[dict], free: int = FREE_PICKS_PER_LEAGUE) -> list[dict]:
    """Deja el pronóstico de los `free` partidos más próximos y bloquea el resto.

    El calendario (equipos, fecha, cuotas públicas) se conserva para que el usuario
    vea qué se pierde. El recorte se hace aquí, no en el front, para que no baste
    con mirar la respuesta de red.
    """
    order = sorted(range(len(matches)), key=lambda i: matches[i].get("date") or "")
    free_idx = set(order[:free])
    result = []
    for i, match in enumerate(matches):
        if i in free_idx:
            result.append({**match, "locked": False})
        else:
            result.append({**match, **{k: None for k in _LOCKED_FIELDS}, "locked": True})
    return result


def rules_text(home: str, away: str, markets: dict, stored: str | None) -> str:
    """Resumen por reglas con el estado actual de los equipos.

    Se recalcula al mostrarlo (las probabilidades siguen siendo las publicadas)
    para que los pronósticos antiguos también tengan el texto completo.
    """
    try:
        return prediction.generate_analysis(home, away, markets)[0] or (stored or "")
    except Exception:  # noqa: BLE001 — el texto guardado siempre sirve
        logger.exception("[analysis] No se pudo recalcular el resumen de %s vs %s", home, away)
        return stored or ""


def build_live_matches(
    response: Response,
    league_id: int = 140,
    days_ahead: int = DEFAULT_DAYS_AHEAD,
    include_odds: bool = True,
    unlocked: bool = True,
    odds_markets: str | None = None,
    alternate_budget: int = 0,
):
    """Próximos partidos desde football-data.org con predicciones AI reales.

    Sin sesión (`unlocked=False`) solo los primeros partidos llevan pronóstico.
    """
    days_ahead = clamp_days_ahead(days_ahead)
    raw_matches = fetch_upcoming_matches(league_id, days_ahead)
    fetch_meta = get_last_fixtures_fetch_meta()
    response.headers["X-Fixtures-Cache"] = "HIT" if fetch_meta.get("cache_hit") else "MISS"
    response.headers["X-Fixtures-Cache-TTL"] = str(fetch_meta.get("ttl_seconds", ""))
    response.headers["X-Fixtures-Days-Ahead"] = str(fetch_meta.get("days_ahead", days_ahead))
    response.headers["X-Fixtures-Upstream-Calls"] = str(fetch_meta.get("upstream_calls", 0))

    if not raw_matches:
        logger.info(
            "[matches/live] league_id=%s sin partidos en los próximos %s días "
            "(off-season o no publicados) cache=%s",
            league_id,
            days_ahead,
            response.headers["X-Fixtures-Cache"],
        )
        return []

    total_jornadas = get_total_rounds(league_id)
    result = []

    UNKNOWN = {"?", "", "tbd", "tba"}
    competition_code = LEAGUE_ID_TO_CODE.get(league_id, "")

    # Cuotas opcionales, independientes del pronóstico publicado.
    sport_key = SPORT_KEY_MAP.get(competition_code, "")
    odds_list = fetch_sport_odds(sport_key, odds_markets) if include_odds and sport_key and odds_markets else (
        fetch_sport_odds(sport_key) if include_odds and sport_key else []
    )

    # 1) Filtrar y preparar datos de cada partido
    prepared: list[dict] = []
    for raw in raw_matches:
        match_info = normalize_match(raw)
        home_name  = match_info["home_team"]
        away_name  = match_info["away_team"]

        if (home_name.strip().lower() in UNKNOWN or away_name.strip().lower() in UNKNOWN
                or home_name.lower().startswith("winner") or home_name.lower().startswith("loser")
                or away_name.lower().startswith("winner") or away_name.lower().startswith("loser")):
            continue

        published = get_or_publish(match_info["match_id"], competition_code, match_info["date"])
        if not published:
            if competition_code in prediction.UNVALIDATED_NATIONAL_COMPETITIONS:
                logger.info("[prediction] %s requiere un backtest propio; no se publica %s", competition_code, match_info["match_id"])
                continue
            home_state = prediction.find_team(home_name)
            away_state = prediction.find_team(away_name)
            if not home_state or not away_state:
                logger.warning("[prediction] Equipo sin identidad histórica: %s / %s", home_name, away_name)
                continue
            features = prediction.compute_features(home_name, away_name, match_info["date"])
            model_markets = prediction.predict_markets(features)
            if not model_markets:
                logger.warning("[prediction] Modelos incompletos; no se publica %s", match_info["match_id"])
                continue
            rule_text, _ = prediction.generate_analysis(home_name, away_name, model_markets)
            prediction_source = "model_cold_start" if home_state.get("cold_start") or away_state.get("cold_start") else "model"
            published = get_or_publish(
                match_info["match_id"], competition_code, match_info["date"],
                model_markets, rule_text, prediction.MODEL_VERSION, prediction_source,
                home_name, away_name,
            )
            if not published:
                continue

        supplemental = published.supplemental_markets
        if "under35" not in published.markets and supplemental is None and "under35" in prediction.models_dict:
            try:
                features = prediction.compute_features(home_name, away_name, match_info["date"])
                new_markets = prediction.predict_markets(features)
                if "under35" in new_markets:
                    supplemental = publish_under35(match_info["match_id"], new_markets["under35"], prediction.MODEL_VERSION)
            except ValueError:
                logger.warning("[prediction] Under 3.5 sin estado de equipos: %s", match_info["match_id"])
        combined_markets = {**published.markets, **(supplemental or {})}

        # Cuotas reales (h2h + totals + btts en una sola búsqueda)
        real = get_all_markets_from_odds(competition_code, home_name, away_name, odds_list)
        x12     = real["x12"]
        totals  = real["totals"]   # {over15, under15, over25, ... odd_over25, ...}
        btts_mk = real["btts"]
        recommendations = published.recommendations
        if recommendations is None:
            recommendations = publish_recommendations(
                match_info["match_id"],
                select_recommendations(combined_markets, x12, totals),
            )
        alternate_recommendations = published.alternate_recommendations
        if alternate_recommendations is None and alternate_budget > 0 and sport_key:
            kickoff = datetime.fromisoformat(match_info["date"].replace("Z", "+00:00"))
            if datetime.now(timezone.utc) < kickoff <= datetime.now(timezone.utc) + timedelta(days=7):
                odds_game, _ = find_match_odds(home_name, away_name, odds_list)
                if odds_game and odds_game.get("id"):
                    alternate_budget -= 1
                    event = fetch_event_alternates(sport_key, odds_game["id"])
                    alternate_odds = extract_event_alternates(event, home_name, away_name)
                    alternate_recommendations = publish_alternate_recommendations(
                        match_info["match_id"],
                        select_recommendations(combined_markets, None, {}, alternate_odds),
                    )
        all_recommendations = rank_recommendations(recommendations, alternate_recommendations)

        prepared.append({
            "match_info": match_info,
            "markets":    combined_markets,
            "x12":        x12,
            "totals":     totals,
            "btts_mk":    btts_mk,
            "rule_text":  rules_text(home_name, away_name, published.markets, published.analysis),
            "published_at": published.published_at.isoformat(),
            "model_version": published.model_version,
            "features_source": published.features_source,
            "recommendations": all_recommendations or None,
        })

    # Construir respuesta final desde las probabilidades publicadas.
    for p in prepared:
        mi       = p["match_info"]
        analysis = p["rule_text"]
        x12      = p["x12"]
        totals   = p["totals"]
        btts_mk  = p["btts_mk"]

        # Cuotas decimales para mostrar en el frontend
        odds_raw = None
        if x12:
            odds_raw = {
                "home":       x12["home_odd"],
                "draw":       x12["draw_odd"],
                "away":       x12["away_odd"],
                "bookmaker":  x12["bookmaker"],
            }

        # Cuotas de mercados de goles para mostrar en el frontend
        totals_raw = {
            k: v for k, v in totals.items() if k.startswith("odd_")
        } if totals else {}
        if totals_raw and x12:
            totals_raw["bookmaker"] = x12["bookmaker"]

        btts_raw = None
        if btts_mk:
            btts_raw = {
                "yes": btts_mk["odd_yes"],
                "no":  btts_mk["odd_no"],
            }

        result.append({
            **mi,
            "total_jornadas":  total_jornadas,
            "round":           f"Regular Season - {mi['jornada']}" if mi.get("jornada") else None,
            "markets":         p["markets"],
            "ext_markets":     None,
            "odds_raw":        odds_raw,
            "totals_raw":      totals_raw if totals_raw else None,
            "btts_raw":        btts_raw,
            "analysis":        analysis,
            "features_source": p["features_source"],
            "published_at": p["published_at"],
            "model_version": p["model_version"],
            "recommendations": p["recommendations"],
            "bookmaker_markets": {"1x2": x12, "totals": totals, "btts": btts_mk},
        })

    if not unlocked:
        result = lock_beyond_free(result)
    response.headers["X-Matches-Locked"] = str(sum(1 for m in result if m.get("locked")))
    response.headers["X-Matches-Raw-Count"] = str(len(raw_matches))
    response.headers["X-Matches-Returned"] = str(len(result))
    response.headers["X-Team-State-Loaded"] = str(prediction.team_count() > 0).lower()

    return result
