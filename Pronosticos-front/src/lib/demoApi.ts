import snapshot from '../demo/snapshot.json';

/** Responde las mismas rutas públicas que la API con los datos copiados. */
export function demoResponse(path: string): unknown {
  const url = new URL(path, 'http://demo');
  switch (url.pathname) {
    case '/api/matches/live': {
      const matches: Record<string, unknown> = snapshot.matches;
      return matches[url.searchParams.get('league_id') ?? ''] ?? [];
    }
    case '/api/predictions/results':
      return snapshot.results;
    case '/api/predictions/stats': {
      const stats: Record<string, unknown> = snapshot.stats;
      return stats[url.searchParams.get('period') ?? '30d'];
    }
    case '/api/model/backtest':
      return snapshot.backtest;
    default:
      throw new Error('No disponible en la demostración');
  }
}
