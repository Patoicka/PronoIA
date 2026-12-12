import { apiIdForLeague } from '../data/leagues';
import type { ApiMatch, Match } from '../types/match';
import { apiJson } from './api';
import { mapApiMatch } from './mapApiMatch';

export async function getLeagueMatches(leagueName: string, signal?: AbortSignal): Promise<Match[]> {
  const leagueId = apiIdForLeague(leagueName);
  const raw = await apiJson<ApiMatch[]>(
    `/api/matches/live?league_id=${leagueId}&days_ahead=45`,
    { cache: 'no-store', signal },
  );
  return raw
    .map((match) => mapApiMatch(match, leagueName, leagueId))
    .filter((match): match is Match => match !== null);
}
