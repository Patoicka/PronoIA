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
    <section className="flex flex-col gap-5 fade-in">
      <header>
        <h1 className="text-page-title">Resultados de los pronósticos</h1>
        <p className="mt-1 measure" style={{ color: 'var(--text-muted)', fontSize: 'var(--text-control-size)' }}>
          Probabilidades publicadas antes del partido, comparadas con el marcador final.
        </p>
      </header>

      {state.status === 'loading' && <PageLoader label="Cargando resultados…" />}

      {state.status === 'error' && (
        <div className="error-state" role="alert">
          <p className="text-title" style={{ fontSize: 'var(--text-read-size)', marginBottom: '0.35rem' }}>
            No pudimos cargar los resultados
          </p>
          <p className="text-meta" style={{ color: 'var(--text-muted)' }}>
            Revisa tu conexión e inténtalo de nuevo en unos segundos.
          </p>
          <button
            type="button"
            className="btn-primary mt-3"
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
            <ArrowRight size={16} aria-hidden />
          </NavLink>
        </div>
      )}

      {state.status === 'ready' && state.rows.length > 0 && (
        <ul className="grid gap-3 lg:grid-cols-2">
          {state.rows.map((row) => (
            <li key={row.match_id} className="panel px-4 py-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <p className="text-meta truncate">
                  {row.competition} · {new Date(row.kickoff_at).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}
                </p>
                <span
                  className="flex-shrink-0 rounded-full px-2.5 py-0.5 font-semibold"
                  style={{
                    fontSize: 'var(--text-label-size)',
                    color: row.correct ? 'var(--value)' : 'var(--danger)',
                    background: row.correct ? 'var(--value-bg)' : 'var(--danger-bg)',
                    border: `1px solid ${row.correct ? 'var(--value-border)' : 'var(--danger-border)'}`,
                  }}
                >
                  {row.correct ? 'Acertado' : 'Fallado'}
                </span>
              </div>
              <h2
                className="grid items-center gap-3 font-semibold"
                style={{ gridTemplateColumns: 'minmax(0,1fr) auto minmax(0,1fr)', fontSize: 'var(--text-read-size)', color: 'var(--text)' }}
              >
                <span className="truncate">{row.home_team}</span>
                <span className="text-mono px-2 py-0.5 rounded-[var(--radius-sm)]" style={{ background: 'var(--surface-2)' }}>
                  {row.home_score}–{row.away_score}
                </span>
                <span className="truncate text-right">{row.away_team}</span>
              </h2>
              <p className="text-meta">
                Pronóstico: <span style={{ color: 'var(--text)' }}>{labels[row.pick]}</span> (
                {row.markets['1x2'][row.pick].toFixed(1)}%) · publicado{' '}
                {new Date(row.published_at).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
