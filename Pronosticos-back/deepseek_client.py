"""Cliente narrativo opcional; no se llama durante la carga de partidos."""

import logging
import os
import requests
from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger(__name__)

# DeepSeek
# ---------------------------------------------------------------------------
DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY", "")
DEEPSEEK_BASE    = "https://api.deepseek.com/v1"

# Cache en memoria: evita llamar a DeepSeek dos veces por el mismo partido
_deepseek_cache: dict[int, str] = {}


def _call_deepseek(match_id: int, home_name: str, away_name: str, data_summary: str) -> str:
    """Llama a DeepSeek Chat para generar análisis narrativo. Retorna '' si falla."""
    if not DEEPSEEK_API_KEY:
        return ""
    if match_id in _deepseek_cache:
        return _deepseek_cache[match_id]

    prompt = (
        f"Eres un analista de fútbol experto. Genera UN párrafo conciso (3-4 oraciones) en español "
        f"analizando este partido para apostadores deportivos.\n\n"
        f"Partido: {home_name} (local) vs {away_name} (visitante)\n"
        f"Datos del modelo IA:\n{data_summary}\n\n"
        f"Instrucciones:\n"
        f"- Usa los datos como base PERO añade contexto real si lo conoces (títulos recientes, figura del equipo, rivalidades históricas)\n"
        f"- Sé directo y convincente, como un experto dando su opinión clara\n"
        f"- Traduce los datos técnicos a lenguaje natural (no digas 'Elo', di 'nivel histórico')\n"
        f"- Evita frases absolutas o despectivas como 'no tiene oportunidad', 'es completamente superior', 'diferencia abismal', 'sin complicaciones', 'aplastante', 'dominará fácilmente'. En su lugar usa lenguaje matizado: 'parte como favorito', 'tiene ventaja', 'se espera que...'\n"
        f"- Máximo 90 palabras\n"
        f"- Solo el párrafo, sin títulos ni listas"
    )

    try:
        resp = requests.post(
            f"{DEEPSEEK_BASE}/chat/completions",
            headers={"Authorization": f"Bearer {DEEPSEEK_API_KEY}", "Content-Type": "application/json"},
            json={
                "model": "deepseek-chat",
                "messages": [{"role": "user", "content": prompt}],
                "max_tokens": 220,
                "temperature": 0.65,
            },
            timeout=18,
        )
        resp.raise_for_status()
        text = resp.json()["choices"][0]["message"]["content"].strip()
        _deepseek_cache[match_id] = text
        return text
    except Exception as e:
        logger.warning("[DeepSeek] Error para %s vs %s: %s", home_name, away_name, e)
        return ""

# ---------------------------------------------------------------------------
