"""Almacenamiento de pronósticos publicados antes del comienzo."""

from datetime import datetime, timezone

from sqlalchemy.exc import IntegrityError

from database import SessionLocal
from models import PublishedPrediction


def get_or_publish(match_id: int, competition_code: str, kickoff: str,
                   markets: dict | None = None, analysis: str = "",
                   model_version: str = "unknown", features_source: str = "unknown",
                   home_team: str = "", away_team: str = ""):
    """Solo la primera publicación prepartido escribe probabilidades."""
    with SessionLocal() as db:
        existing = db.query(PublishedPrediction).filter_by(
            provider="football-data.org", provider_match_id=match_id
        ).first()
        if existing:
            return existing
        if not kickoff:
            return None
        try:
            kickoff_at = datetime.fromisoformat(kickoff.replace("Z", "+00:00"))
        except ValueError:
            return None
        if not markets or datetime.now(timezone.utc) >= kickoff_at:
            return None
        record = PublishedPrediction(
            provider="football-data.org", provider_match_id=match_id,
            competition_code=competition_code, kickoff_at=kickoff_at,
            home_team=home_team, away_team=away_team,
            markets=markets, analysis=analysis, model_version=model_version,
            features_source=features_source,
        )
        db.add(record)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            return db.query(PublishedPrediction).filter_by(
                provider="football-data.org", provider_match_id=match_id
            ).first()
        db.refresh(record)
        return record


def settle(match_id: int, home_score: int, away_score: int) -> bool:
    with SessionLocal() as db:
        record = db.query(PublishedPrediction).filter_by(
            provider="football-data.org", provider_match_id=match_id
        ).first()
        if not record:
            return False
        if record.settled_at is None:
            record.final_home_score = home_score
            record.final_away_score = away_score
            record.settled_at = datetime.now(timezone.utc)
            db.commit()
        return True
