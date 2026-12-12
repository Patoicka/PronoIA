"""Aplica migraciones pendientes antes de arrancar la API o los trabajos."""

from pathlib import Path

from alembic import command
from alembic.config import Config


def init() -> None:
    config = Config(str(Path(__file__).resolve().parent / "alembic.ini"))
    command.upgrade(config, "head")
    print("Migraciones aplicadas")


if __name__ == "__main__":
    init()
