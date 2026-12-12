import { useEffect, useState } from 'react';
import { apiJson } from '../lib/api';

interface PublishedResult {
  match_id: number;
  competition: string;
  home_team: string;
  away_team: string;
  kickoff_at: string;
  published_at: string;
  home_score: number;
  away_score: number;
  pick: 'home' | 'draw' | 'away';
  correct: boolean;
  markets: { '1x2': { home: number; draw: number; away: number } };
}

const labels = { home: 'Local', draw: 'Empate', away: 'Visitante' };

export function Results() {
  const [rows, setRows] = useState<PublishedResult[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    apiJson<PublishedResult[]>('/api/predictions/results?limit=100', { signal: controller.signal })
      .then(setRows)
      .catch((cause) => { if (!controller.signal.aborted) setError(String(cause)); });
    return () => controller.abort();
  }, []);

  return (
    <section className="stack-dense fade-in">
      <header>
        <h1 className="text-title">Resultados de los pronósticos</h1>
        <p className="text-meta">Probabilidades publicadas antes del partido, comparadas con el marcador final.</p>
      </header>
      {error && <p className="text-meta" role="alert">No se pudieron cargar los resultados: {error}</p>}
      {!error && rows.length === 0 && <p className="text-meta">Aún no hay partidos finalizados con pronóstico publicado.</p>}
      <div className="stack-dense">
        {rows.map((row) => (
          <article key={row.match_id} className="panel p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-meta">{row.competition} · {new Date(row.kickoff_at).toLocaleDateString('es')}</p>
                <h2 className="font-semibold">{row.home_team} {row.home_score}–{row.away_score} {row.away_team}</h2>
              </div>
              <span className="badge-soft" style={{ color: row.correct ? 'var(--success)' : 'var(--danger)' }}>
                {row.correct ? 'Acertado' : 'Fallado'}
              </span>
            </div>
            <p className="text-meta mt-2">
              Pronóstico: {labels[row.pick]} ({row.markets['1x2'][row.pick].toFixed(1)}%) · Publicado {new Date(row.published_at).toLocaleString('es')}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
