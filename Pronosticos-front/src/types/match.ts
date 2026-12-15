export interface TeamPrediction {
  expectedGoals: number;
  corners: number;
  cards: number;
  possession: number;
  shots: number;
}

export interface PlayerPrediction {
  playerName: string;
  team: string;
  market: string;
  line: string;
  odds: string;
  prob: number;
}

export interface MultiMarkets {
  win1: number;
  draw: number;
  win2: number;
  over15?: number;
  over25: number;
  under35?: number;
  btts?: number;
  dc1x: number;
  dcx2: number;
}

export interface Recommendation {
  market: 'home' | 'draw' | 'away' | 'over25' | 'under35' | 'dc_1x' | 'dc_x2';
  label: string;
  probability: number;
  odd: number;
  ev: number;
  category: 'value' | 'high_confidence' | 'medium_confidence' | 'risky';
  bookmaker: string;
  primary: boolean;
}

export interface ExtMarkets {
  xg_home: number;
  xg_away: number;
  goals_home_over05: number;
  goals_home_over15: number;
  goals_home_over25: number;
  goals_away_over05: number;
  goals_away_over15: number;
  goals_away_over25: number;
  goals_over35: number;
  // Cuotas estimadas goles por equipo
  odd_gh_over05?: number;
  odd_gh_over15?: number;
  odd_gh_over25?: number;
  odd_ga_over05?: number;
  odd_ga_over15?: number;
  odd_ga_over25?: number;
  corners_home_avg: number;
  corners_away_avg: number;
  corners_total_avg: number;
  corners_over85: number;
  corners_over95: number;
  corners_over105: number;
  // Cuotas estimadas corners
  odd_corners_over85?: number;
  odd_corners_over95?: number;
  odd_corners_over105?: number;
  cards_home_avg: number;
  cards_away_avg: number;
  cards_total_avg: number;
  cards_over25: number;
  cards_over35: number;
  cards_over45: number;
  // Cuotas estimadas tarjetas
  odd_cards_over25?: number;
  odd_cards_over35?: number;
  odd_cards_over45?: number;
}

export interface PlayerStat {
  id: number;
  name: string;
  position: string;
  nationality: string;
  team: string;
  team_id: number;
  goals: number;
  assists: number;
  played: number;
  goals_pg: number;
  assists_pg: number;
  shots_pg: number;
  shots_ot_pg: number;
  fouls_pg: number;
  cards_pg: number;
  prob_goal: number;
  prob_shot15: number;
  prob_shot25: number;
  prob_card: number;
}

export interface Match {
  /** match_id del proveedor; identifica el partido en la URL (?match=). */
  id?: number;
  home: string;
  away: string;
  homeLogo?: string;
  awayLogo?: string;
  time: string;
  conf: number;
  pick: string;
  odds: string;
  league?: string;
  live?: boolean;
  matchday?: number;
  totalMatchdays?: number;
  stage?: string;
  stageLabel?: string;
  sortDate?: string;
  analysis?: string;
  contextSummary?: string;
  extMarkets?: ExtMarkets;
  leagueId?: number;
  oddsRaw?: { home: number; draw: number; away: number; bookmaker: string };
  totalsRaw?: Record<string, number>;
  bttsRaw?: Record<string, number>;
  featuresSource?: string;
  homePred?: TeamPrediction;
  awayPred?: TeamPrediction;
  playerPreds?: PlayerPrediction[];
  multiMarkets?: MultiMarkets;
  recommendations?: Recommendation[];
  /** Pronóstico reservado a usuarios con sesión: el back no lo envía. */
  locked?: boolean;
}

/** Respuesta de /api/matches/live antes de adaptarla a la vista. */
export interface ApiMatch {
  match_id: number;
  date: string;
  status?: string;
  stage?: string;
  stage_label?: string;
  jornada?: number;
  total_jornadas?: number;
  home_team: string;
  away_team: string;
  home_logo?: string;
  away_logo?: string;
  analysis?: string;
  ext_markets?: ExtMarkets | null;
  features_source?: string;
  odds_raw?: Match['oddsRaw'];
  totals_raw?: Match['totalsRaw'];
  btts_raw?: Match['bttsRaw'];
  recommendations?: Match['recommendations'] | null;
  locked?: boolean;
  markets?: {
    '1x2'?: { home: number; draw: number; away: number };
    over15?: number;
    over25?: number;
    under35?: number;
    btts?: number;
    dc_1x?: number;
    dc_x2?: number;
  } | null;
}

