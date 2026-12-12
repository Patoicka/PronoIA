import { apiIdForLeague } from '../data/leagues';
import type { ApiMatch, Match } from '../types/match';
import { apiJson } from './api';
import { mapApiMatch } from './mapApiMatch';

/**
 * Caché en memoria por liga, compartida por Inicio y Predicciones.
 * - Fresca (< 5 min): se usa sin pedir nada.
 * - Vieja: se muestra al instante y se refresca en segundo plano.
 * - Peticiones simultáneas de la misma liga comparten una sola llamada.
 * Los errores no se guardan: el siguiente intento vuelve a pedir.
 */
const FRESH_MS = 5 * 60 * 1000;

interface Entry {
  data?: Match[];
  fetchedAt: number;
  inflight?: Promise<Match[]>;
}

const cache = new Map<string, Entry>();

async function fetchLeague(leagueName: string): Promise<Match[]> {
  const leagueId = apiIdForLeague(leagueName);
  const raw = await apiJson<ApiMatch[]>(
    `/api/matches/live?league_id=${leagueId}&days_ahead=45`,
    { cache: 'no-store' },
  );
  return raw
    .map((match) => mapApiMatch(match, leagueName, leagueId))
    .filter((match): match is Match => match !== null);
}

/** Datos ya descargados de la liga (aunque estén viejos) y si siguen frescos. */
export function peekLeagueMatches(leagueName: string): { data: Match[]; fresh: boolean } | null {
  const entry = cache.get(leagueName);
  if (!entry?.data) return null;
  return { data: entry.data, fresh: Date.now() - entry.fetchedAt < FRESH_MS };
}

/**
 * Partidos de una liga. Devuelve la caché si está fresca; si no, descarga.
 * `signal` solo deja de esperar: no cancela la descarga compartida.
 */
export function getLeagueMatches(leagueName: string, signal?: AbortSignal): Promise<Match[]> {
  const entry = cache.get(leagueName) ?? { fetchedAt: 0 };
  if (entry.data && Date.now() - entry.fetchedAt < FRESH_MS) return Promise.resolve(entry.data);

  if (!entry.inflight) {
    entry.inflight = fetchLeague(leagueName)
      .then((data) => {
        entry.data = data;
        entry.fetchedAt = Date.now();
        return data;
      })
      .finally(() => {
        entry.inflight = undefined;
      });
    cache.set(leagueName, entry);
  }

  if (!signal) return entry.inflight;
  return new Promise<Match[]>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    entry.inflight!.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}
