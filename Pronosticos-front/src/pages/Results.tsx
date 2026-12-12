import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { apiJson } from '../lib/api';
import { PageLoader } from '../components/ui/PageLoader';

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

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; rows: PublishedResult[] };

const labels = { home: 'Local', draw: 'Empate', away: 'Visita' };

export function Results() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiJson<PublishedResult[]>('/api/predictions/results?limit=100', { signal: controller.signal })
      .then((rows) => setState({ status: 'ready', rows }))
      .catch((cause) => {
        if (controller.signal.aborted) return;
        console.error('[Results] Error al cargar resultados:', cause);
        setState({ status: 'error' });
      });
    return () => controller.abort();
  }, [reloadToken]);

  const retry = () => {
    setState({ status: 'loading' });
    setReloadToken((n) => n + 1);
  };

  return (
    <section className="stack-dense fade-in">
      <header>
        <h1 className="text-title mb-0.5" style={{ fontSize: '1.5rem' }}>
          Resultados de los pronósticos
        </h1>
        <p className="text-meta" style={{ color: 'var(--text-muted)' }}>
          Probabilidades publicadas antes del partido, comparadas con el marcador final.
        </p>
      </header>

      {state.status === 'loading' && <PageLoader label="Cargando resultados…" />}

      {state.status === 'error' && (
        <div className="error-state" role="alert">
          <p className="text-title" style={{ fontSize: '0.95rem', marginBottom: '0.35rem' }}>
            No pudimos cargar los resultados
          </p>
          <p className="text-meta" style={{ color: 'var(--text-muted)' }}>
            Revisa tu conexión e inténtalo de nuevo en unos segundos.
          </p>
          <button
            type="button"
            className="btn-primary mt-3"
            style={{ height: '2.25rem', paddingInline: '1rem', fontSize: '0.8125rem' }}
            onClick={retry}
          >
            Reintentar
          </button>
        </div>
      )}

      {state.status === 'ready' && state.rows.length === 0 && (
        <div className="empty-state">
          <p className="text-body" style={{ color: 'var(--text-muted)' }}>
            Todavía no hay partidos terminados con pronóstico publicado.
          </p>
          <p className="text-meta mt-2">
            Cada pronóstico se publica antes del partido y aparece aquí cuando termina, marcado como
            acertado o fallado.
          </p>
          <NavLink to="/predictions" className="btn-primary mt-3 inline-flex">
            Ver próximos partidos
            <ArrowRight size={16} />
          </NavLink>
        </div>
      )}

      {state.status === 'ready' && state.rows.length > 0 && (
        <div className="stack-dense">
          {state.rows.map((row) => (
            <article key={row.match_id} className="panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-meta">
                    {row.competition} · {new Date(row.kickoff_at).toLocaleDateString('es')}
                  </p>
                  <h2 className="font-semibold">
                    {row.home_team} {row.home_score}–{row.away_score} {row.away_team}
                  </h2>
                </div>
                <span
                  className="badge-soft"
                  style={{ color: row.correct ? 'var(--success)' : 'var(--danger)' }}
                >
                  {row.correct ? 'Acertado' : 'Fallado'}
                </span>
              </div>
              <p className="text-meta mt-2">
                Pronóstico: {labels[row.pick]} ({row.markets['1x2'][row.pick].toFixed(1)}%) ·
                Publicado {new Date(row.published_at).toLocaleString('es')}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
