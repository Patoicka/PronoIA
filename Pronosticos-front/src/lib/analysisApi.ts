import { apiJson } from './api';

/** Respuesta de /api/matches/{id}/analysis. */
export interface MatchAnalysis {
  match_id: number;
  text: string;
  /** `ai`: redactado con IA y guardado; `rules`: resumen automático del modelo. */
  source: 'ai' | 'rules';
  /** Por qué no hay texto de IA (solo con source = rules). */
  reason?: 'disabled' | 'started' | 'unavailable' | 'user_limit' | 'daily_limit' | null;
  generated_at?: string | null;
}

/**
 * Solo se guarda el análisis de IA: es definitivo. Un resumen por reglas puede
 * mejorar más tarde (p. ej. tras un fallo del proveedor), así que se vuelve a pedir
 * al reabrir el partido, no en cada render.
 */
const cache = new Map<number, MatchAnalysis>();
const inflight = new Map<number, Promise<MatchAnalysis>>();

export function peekMatchAnalysis(matchId: number): MatchAnalysis | undefined {
  return cache.get(matchId);
}

export function getMatchAnalysis(matchId: number): Promise<MatchAnalysis> {
  const hit = cache.get(matchId);
  if (hit) return Promise.resolve(hit);
  let request = inflight.get(matchId);
  if (!request) {
    request = apiJson<MatchAnalysis>(`/api/matches/${matchId}/analysis`)
      .then((data) => {
        if (data.source === 'ai') cache.set(matchId, data);
        return data;
      })
      .finally(() => inflight.delete(matchId));
    inflight.set(matchId, request);
  }
  return request;
}

/**
 * Solo lectura: el análisis de IA ya guardado en el back, o null si aún no existe.
 * Nunca genera ni gasta tokens; se usa al abrir el partido para la vista previa.
 */
export async function getStoredAnalysis(matchId: number): Promise<MatchAnalysis | null> {
  const hit = cache.get(matchId);
  if (hit) return hit;
  const data = await apiJson<MatchAnalysis | null>(`/api/matches/${matchId}/analysis/stored`);
  if (data?.source === 'ai') cache.set(matchId, data);
  return data?.source === 'ai' ? data : null;
}
