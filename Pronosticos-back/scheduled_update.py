"""Actualización periódica sin intervención: resultados, equipos y pronósticos nuevos.

Lo ejecuta la tarea de Windows creada con register_scheduled_task.ps1. Arranca
Docker si la base no responde y registra todo en data/logs/scheduled_update.log.
Con --odds solo captura cuotas: consume hasta 30 créditos, así que va en una tarea
aparte, dos veces por semana, y no se reintenta.
"""

import logging
import os
import re
import shutil
import subprocess
import sys
import time
from logging.handlers import RotatingFileHandler
from pathlib import Path

import psycopg
from dotenv import load_dotenv
from sqlalchemy.engine import make_url

ROOT = Path(__file__).resolve().parent
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
# El proveedor limita las consultas por minuto: se espera entre pasos y reintentos.
RATE_LIMIT_PAUSE = 75
logger = logging.getLogger("scheduled_update")


def redact(text: str) -> str:
    """Los errores de red pueden incluir la URL con la clave del proveedor."""
    return re.sub(r"(apiKey=)[^&\s]+", r"\1***", text.strip()[-1500:])


def run(command: list[str], timeout: int) -> bool:
    env = {**os.environ, "PYTHONUTF8": "1"}
    try:
        result = subprocess.run(command, cwd=ROOT, env=env, timeout=timeout,
                                capture_output=True, text=True, encoding="utf-8",
                                errors="replace", creationflags=NO_WINDOW)
    except (OSError, subprocess.TimeoutExpired) as exc:
        logger.error("%s: %s", Path(command[-1]).name, exc)
        return False
    if result.returncode:
        logger.error("Falló %s (código %d): %s", Path(command[-1]).name,
                     result.returncode, redact(result.stderr))
        return False
    logger.info("%s: %s", Path(command[-1]).name, redact(result.stdout))
    if result.stderr.strip():
        logger.warning("%s: %s", Path(command[-1]).name, redact(result.stderr))
    return True


def run_job(script: str) -> bool:
    command = [sys.executable, str(ROOT / script)]
    if run(command, timeout=300):
        return True
    time.sleep(RATE_LIMIT_PAUSE)
    return run(command, timeout=300)


def database_ready() -> bool:
    url = make_url(os.environ["DATABASE_URL"])
    try:
        psycopg.connect(host=url.host, port=url.port or 5432, user=url.username,
                         password=url.password, dbname=url.database,
                         connect_timeout=3).close()
        return True
    except psycopg.OperationalError:
        return False


def ensure_database() -> bool:
    if database_ready():
        return True
    docker = shutil.which("docker")
    if docker is None:
        logger.error("La base no responde y no se encontró docker en el PATH")
        return False
    logger.info("La base no responde; se inicia Docker")
    run([docker, "desktop", "start"], timeout=300)
    run([docker, "compose", "up", "-d", "db"], timeout=300)
    for _ in range(30):
        if database_ready():
            return True
        time.sleep(2)
    logger.error("La base sigue sin responder")
    return False


def main() -> int:
    load_dotenv(ROOT / ".env")
    logs = ROOT / "data" / "logs"
    logs.mkdir(parents=True, exist_ok=True)
    handler = RotatingFileHandler(logs / "scheduled_update.log", maxBytes=1_000_000,
                                  backupCount=3, encoding="utf-8")
    logging.basicConfig(level=logging.INFO, handlers=[handler],
                        format="%(asctime)s %(levelname)s %(message)s")
    try:
        if not ensure_database():
            return 1
        if "--odds" in sys.argv[1:]:
            odds = run([sys.executable, str(ROOT / "prefetch_recommendations.py")], timeout=300)
            logger.info("Fin: cuotas=%s", "ok" if odds else "ERROR")
            return 0 if odds else 1
        # Primero los resultados: los pronósticos nuevos usan el estado actualizado.
        results = run_job("run_results_cycle.py")
        time.sleep(RATE_LIMIT_PAUSE)
        predictions = run_job("prefetch_predictions.py")
        logger.info("Fin: resultados=%s pronósticos=%s",
                    "ok" if results else "ERROR", "ok" if predictions else "ERROR")
        return 0 if results and predictions else 1
    except Exception:
        logger.exception("Error inesperado")
        return 1


if __name__ == "__main__":
    sys.exit(main())
