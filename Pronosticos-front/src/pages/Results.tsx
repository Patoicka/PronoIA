import React, { useEffect, useMemo, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { apiJson } from '../lib/api';
import { PageLoader } from '../components/ui/PageLoader';
import { TeamCrest } from '../components/ui/TeamCrest';
import { getTeamLogo } from '../lib/teamLogo';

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

/** Partidos terminados agrupados por día, del más reciente al más antiguo. */
function groupByDay(rows: PublishedResult[]) {
  const groups = new Map<string, { key: string; label: string; items: PublishedResult[] }>();
  const sorted = [...rows].sort((a, b) => b.kickoff_at.localeCompare(a.kickoff_at));
  for (const r of sorted) {
    const d = new Date(r.kickoff_at);
    const key = d.toLocaleDateString('en-CA');
    const label = d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
    if (!groups.has(key)) groups.set(key, { key, label: label.charAt(0).toUpperCase() + label.slice(1), items: [] });
    groups.get(key)!.items.push(r);
  }
  return [...groups.values()];
}

const time = (iso: string) => new Date(iso).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });

/** Equipo con escudo y su marcador; el ganador en negrita. */
const ScoreLine: React.FC<{ name: string; score: number; won: boolean }> = ({ name, score, won }) => (
  <div className="flex items-center gap-2.5 min-w-0">
    <TeamCrest src={getTeamLogo(name)} name={name} size={26} rounded="lg" />
    <span
      className="min-w-0 flex-1 line-clamp-2 break-words"
      style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)', lineHeight: 1.35, fontWeight: won ? 600 : 500 }}
    >
      {name}
    </span>
    <span className="text-mono flex-shrink-0" style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)', fontWeight: won ? 700 : 500 }}>
      {score}
    </span>
  </div>
);

const Outcome: React.FC<{ correct: boolean }> = ({ correct }) => (
  <span
    className="inline-flex items-center justify-center rounded-full px-2.5 py-0.5 font-semibold whitespace-nowrap"
    style={{
      fontSize: 'var(--text-label-size)',
      color: correct ? 'var(--value)' : 'var(--danger)',
      background: correct ? 'var(--value-bg)' : 'var(--danger-bg)',
      border: `1px solid ${correct ? 'var(--value-border)' : 'var(--danger-border)'}`,
    }}
  >
    {correct ? 'Acertado' : 'Fallado'}
  </span>
);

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

  const days = useMemo(() => (state.status === 'ready' ? groupByDay(state.rows) : []), [state]);

  const retry = () => {
    setState({ status: 'loading' });
    setReloadToken((n) => n + 1);
  };

  return (
    <section className="flex flex-col gap-5 sm:gap-6 fade-in">
      <header>
        <h1 className="text-page-title">Resultados de los pronósticos</h1>
        <p className="text-meta mt-1.5 measure" style={{ fontSize: 'var(--text-control-size)' }}>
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
        <div className="flex flex-col gap-5">
          {days.map((day) => (
            <section key={day.key} className="panel overflow-hidden" aria-label={day.label}>
              <div className="panel-band px-4 sm:px-5 py-2.5">
                <div className="results-row-grid items-center">
                  <h2 className="font-semibold min-w-0 truncate" style={{ gridColumn: 'span 2', color: 'var(--text)', fontSize: 'var(--text-control-size)' }}>
                    {day.label}{' '}
                    <span className="font-normal" style={{ color: 'var(--text-dim)' }}>
                      · {day.items.length} {day.items.length === 1 ? 'partido' : 'partidos'}
                    </span>
                  </h2>
                  <span className="results-col text-eyebrow" aria-hidden>Pronóstico</span>
                  <span className="results-col text-eyebrow justify-center" aria-hidden>Resultado</span>
                </div>
              </div>
              <ul>
                {day.items.map((row) => (
                  <li key={row.match_id} className="results-row px-4 sm:px-5 py-3">
                    <div className="results-row-grid items-center">
                      <span className="flex flex-col gap-0.5 self-start pt-1">
                        <span className="text-mono" style={{ color: 'var(--text-muted)', fontSize: 'var(--text-control-size)' }}>
                          {time(row.kickoff_at)}
                        </span>
                      </span>
                      <div className="results-teams flex flex-col gap-1.5 min-w-0 w-full max-w-[26rem]">
                        <ScoreLine name={row.home_team} score={row.home_score} won={row.home_score > row.away_score} />
                        <ScoreLine name={row.away_team} score={row.away_score} won={row.away_score > row.home_score} />
                        <p className="text-meta truncate">{row.competition}</p>
                      </div>
                      <p className="results-pick">
                        <span className="results-pick__label">Pronóstico</span>
                        <span style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)', fontWeight: 500 }}>
                          {labels[row.pick]}
                        </span>{' '}
                        <span className="text-mono" style={{ color: 'var(--text-muted)', fontSize: 'var(--text-control-size)' }}>
                          {row.markets['1x2'][row.pick].toFixed(0)}%
                        </span>
                      </p>
                      <span className="results-outcome">
                        <Outcome correct={row.correct} />
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="text-meta">
            Cada pronóstico se publica antes del partido y no se modifica después.
          </p>
        </div>
      )}
    </section>
  );
}
