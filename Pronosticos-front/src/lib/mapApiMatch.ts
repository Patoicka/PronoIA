import type { ApiMatch, Match } from '../types/match';

function isKnownTeam(name: string): boolean {
  if (!name || name === '?') return false;
  const lower = name.toLowerCase();
  // Equipos sin confirmar del Mundial (ej. "Winner Match 49", "TBD")
  if (lower === 'tbd' || lower.startsWith('winner') || lower.startsWith('loser')) return false;
  return true;
}

export function mapApiMatch(m: ApiMatch, league: string, leagueId?: number): Match | null {
  if (!isKnownTeam(m.home_team) || !isKnownTeam(m.away_team)) return null;
  const markets = m.markets;
  const x12 = markets?.['1x2'];
  const locked = m.locked === true && !x12;
  if (!x12 && !locked) return null;

  const status = m.status as string | undefined;
  const base = {
    id: typeof m.match_id === 'number' ? m.match_id : undefined,
    home: m.home_team,
    away: m.away_team,
    homeLogo: m.home_logo || undefined,
    awayLogo: m.away_logo || undefined,
    time: new Date(m.date).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }),
    matchday: typeof m.jornada === 'number' ? m.jornada : undefined,
    totalMatchdays: typeof m.total_jornadas === 'number' ? m.total_jornadas : undefined,
    stage: m.stage || undefined,
    stageLabel: m.stage_label || undefined,
    leagueId,
    oddsRaw: m.odds_raw ?? undefined,
    totalsRaw: m.totals_raw ?? undefined,
    bttsRaw: m.btts_raw ?? undefined,
    recommendations: m.recommendations ?? undefined,
    featuresSource: m.features_source,
    sortDate: m.date,
    odds: '—',
    league,
    live: status === 'LIVE' || status === 'HT',
  };

  // Sin sesión: el partido aparece en el calendario, sin probabilidades.
  if (!x12 || !markets) return { ...base, conf: 0, pick: '', locked: true };

  const h = x12.home ?? 0;
  const d = x12.draw ?? 0;
  const a = x12.away ?? 0;
  const top = Math.max(h, d, a);
  const pick = top === d ? 'X' : top === h ? '1' : '2';

  return {
    ...base,
    analysis: m.analysis || undefined,
    extMarkets: m.ext_markets ?? undefined,
    conf: Math.round(top),
    pick,
    multiMarkets: {
      win1: h,
      draw: d,
      win2: a,
      over15: markets.over15,
      over25: markets.over25 ?? 0,
      under35: markets.under35,
      btts: markets.btts,
      dc1x: markets.dc_1x ?? 0,
      dcx2: markets.dc_x2 ?? 0,
    },
  };
}
