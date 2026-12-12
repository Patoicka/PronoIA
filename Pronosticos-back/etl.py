import pandas as pd
from sqlalchemy import create_engine
from database import SQLALCHEMY_DATABASE_URL
from pathlib import Path
from datetime import datetime, timezone
import hashlib
import json


def _source_manifest(files: list[str]) -> dict:
    metadata_path = Path("data/source.json")
    metadata = json.loads(metadata_path.read_text(encoding="utf-8")) if metadata_path.exists() else {}
    return {
        "created_at": datetime.now(timezone.utc).isoformat(),
        "source": metadata.get("source", "unverified"),
        "license": metadata.get("license", "unverified"),
        "files": {name: hashlib.sha256(Path(name).read_bytes()).hexdigest() for name in files},
    }

def run_etl():
    files = ['data/competitions.csv', 'data/clubs.csv', 'data/games.csv']
    missing = [name for name in files if not Path(name).exists()]
    if missing:
        raise FileNotFoundError(f"Faltan archivos históricos: {missing}")
    engine = create_engine(SQLALCHEMY_DATABASE_URL)
    df_games = pd.read_csv('data/games.csv')
    top_5_leagues = ['GB1', 'ES1', 'IT1', 'L1', 'FR1']
    df_games = df_games[df_games['competition_id'].isin(top_5_leagues)].copy()
    if df_games.empty:
        raise ValueError("El histórico no contiene partidos de las cinco ligas configuradas")
    required = ['game_id', 'competition_id', 'season', 'date', 'home_club_id', 'away_club_id', 'home_club_goals', 'away_club_goals']
    if df_games[required].isna().any().any():
        raise ValueError("El histórico contiene partidos sin identificador, fecha, equipos o marcador")
    if df_games['game_id'].duplicated().any():
        raise ValueError("El histórico contiene game_id duplicados")
    if (df_games['home_club_id'] == df_games['away_club_id']).any():
        raise ValueError("El histórico contiene partidos de un equipo contra sí mismo")
    if (df_games[['home_club_goals', 'away_club_goals']] < 0).any().any():
        raise ValueError("El histórico contiene marcadores negativos")
    
    print("1. Cargando Competiciones...")
    df_comp = pd.read_csv('data/competitions.csv')
    df_comp_db = df_comp[['competition_id', 'name', 'country_name', 'type']].rename(
        columns={'competition_id': 'id', 'country_name': 'country'}
    )
    if df_comp_db['id'].duplicated().any():
        raise ValueError("El catálogo contiene competiciones duplicadas")
    
    print("2. Cargando Equipos y Valores de Mercado...")
    df_clubs = pd.read_csv('data/clubs.csv')
    df_clubs_db = df_clubs[['club_id', 'name', 'stadium_name', 'total_market_value']].rename(
        columns={'club_id': 'id', 'total_market_value': 'market_value'}
    )
    df_clubs_db['market_value'] = df_clubs_db['market_value'].fillna(0.0)
    if df_clubs_db['id'].duplicated().any():
        raise ValueError("El catálogo contiene clubes duplicados")
    known_clubs = set(df_clubs_db['id'])
    referenced_clubs = set(df_games['home_club_id']) | set(df_games['away_club_id'])
    if referenced_clubs - known_clubs:
        raise ValueError(f"Faltan {len(referenced_clubs - known_clubs)} clubes del histórico en clubs.csv")
    
    print("3. Cargando Partidos (Histórico Completo Top 5 Ligas Europeas)...")
    # GB1=Premier League, ES1=La Liga, IT1=Serie A, L1=Bundesliga, FR1=Ligue 1
    
    seasons_data = df_games[['competition_id', 'season']].drop_duplicates()
    seasons_db = pd.DataFrame({
        'competition_id': seasons_data['competition_id'],
        'year': seasons_data['season'].astype(str)
    }).reset_index(drop=True)
    seasons_db['id'] = range(1, len(seasons_db) + 1)
    
    season_map = dict(zip(zip(seasons_db['competition_id'], seasons_db['year']), seasons_db['id']))
    df_games['season_id'] = df_games.apply(lambda row: season_map[(row['competition_id'], str(row['season']))], axis=1)

    df_matches_db = pd.DataFrame()
    df_matches_db['id'] = df_games['game_id']
    df_matches_db['season_id'] = df_games['season_id']
    df_matches_db['home_team_id'] = df_games['home_club_id']
    df_matches_db['away_team_id'] = df_games['away_club_id']
    df_matches_db['date'] = pd.to_datetime(df_games['date'], errors='raise').dt.date
    times = df_games['time'].fillna('').astype(str) if 'time' in df_games else pd.Series('', index=df_games.index)
    valid_times = times.where(times.str.fullmatch(r'\d{1,2}:\d{2}'), '00:00')
    df_matches_db['kickoff_at'] = pd.to_datetime(df_games['date'].astype(str) + ' ' + valid_times, errors='raise')
    df_matches_db['home_score'] = df_games['home_club_goals']
    df_matches_db['away_score'] = df_games['away_club_goals']
    
    def determine_winner(row):
        if row['home_score'] > row['away_score']: return 'home'
        if row['home_score'] < row['away_score']: return 'away'
        return 'draw'
        
    df_matches_db['winner'] = df_matches_db.apply(determine_winner, axis=1)
    with engine.begin() as connection:
        df_comp_db.to_sql('competitions', connection, if_exists='append', index=False)
        df_clubs_db.to_sql('teams', connection, if_exists='append', index=False)
        seasons_db.to_sql('seasons', connection, if_exists='append', index=False)
        df_matches_db.to_sql('matches', connection, if_exists='append', index=False)
    manifest = _source_manifest(files)
    manifest["matches"] = len(df_matches_db)
    manifest["date_from"] = str(df_matches_db['date'].min())
    manifest["date_to"] = str(df_matches_db['date'].max())
    Path("data/processed").mkdir(parents=True, exist_ok=True)
    Path("data/processed/source_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    
    print(f"¡ETL Completado! {len(df_matches_db)} partidos procesados.")

if __name__ == "__main__":
    run_etl()
