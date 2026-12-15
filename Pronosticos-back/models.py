from sqlalchemy import Column, Integer, String, Boolean, Date, DateTime, ForeignKey, JSON, UniqueConstraint, Text
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base


class User(Base):
    __tablename__ = "users"

    id              = Column(Integer, primary_key=True, index=True)
    nombres         = Column(String(100), nullable=False)
    correo          = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    is_active       = Column(Boolean, default=True)
    created_at      = Column(DateTime(timezone=True), server_default=func.now())
    # Constancia de la aceptación de las Políticas (versión y fecha).
    politicas_version      = Column(String(20), nullable=True)
    politicas_aceptadas_at = Column(DateTime(timezone=True), nullable=True)

class Competition(Base):
    __tablename__ = "competitions"
    id = Column(String, primary_key=True, index=True)
    name = Column(String, index=True)
    country = Column(String)
    type = Column(String)  # 'liga' or 'copa'
    
    seasons = relationship("Season", back_populates="competition")

class Season(Base):
    __tablename__ = "seasons"
    id = Column(Integer, primary_key=True, index=True)
    competition_id = Column(String, ForeignKey("competitions.id"))
    year = Column(String)  # ej. '2023/2024'
    
    competition = relationship("Competition", back_populates="seasons")

class Team(Base):
    """Catálogo de equipos del histórico (lo llena etl.py; el entrenamiento usa id y nombre)."""
    __tablename__ = "teams"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)


class Match(Base):
    """Partido del histórico de entrenamiento (lo llena etl.py, lo lee feature_engineering.py)."""
    __tablename__ = "matches"
    id = Column(Integer, primary_key=True, index=True)
    season_id = Column(Integer, ForeignKey("seasons.id"))
    home_team_id = Column(Integer, ForeignKey("teams.id"))
    away_team_id = Column(Integer, ForeignKey("teams.id"))
    date = Column(Date)
    kickoff_at = Column(DateTime(timezone=False), nullable=True)
    home_score = Column(Integer)
    away_score = Column(Integer)
    winner = Column(String)  # 'home', 'away', or 'draw'


class PublishedPrediction(Base):
    """Pronóstico prepartido inmutable y resultado observado por separado."""
    __tablename__ = "published_predictions"
    __table_args__ = (UniqueConstraint("provider", "provider_match_id"),)

    id = Column(Integer, primary_key=True)
    provider = Column(String(30), nullable=False, default="football-data.org")
    provider_match_id = Column(Integer, nullable=False, index=True)
    competition_code = Column(String(20), nullable=False)
    home_team = Column(String(150), nullable=False)
    away_team = Column(String(150), nullable=False)
    kickoff_at = Column(DateTime(timezone=True), nullable=False)
    published_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    model_version = Column(String(50), nullable=False)
    features_source = Column(String(30), nullable=False)
    markets = Column(JSON, nullable=False)
    recommendations = Column(JSON)
    recommendations_at = Column(DateTime(timezone=True))
    alternate_recommendations = Column(JSON)
    alternate_recommendations_at = Column(DateTime(timezone=True))
    supplemental_markets = Column(JSON)
    supplemental_published_at = Column(DateTime(timezone=True))
    supplemental_model_version = Column(String(50))
    analysis = Column(String)
    # Análisis narrativo con IA: se genera una vez por partido bajo demanda y se reutiliza.
    ai_analysis = Column(Text)
    ai_analysis_at = Column(DateTime(timezone=True))
    final_home_score = Column(Integer)
    final_away_score = Column(Integer)
    settled_at = Column(DateTime(timezone=True))
