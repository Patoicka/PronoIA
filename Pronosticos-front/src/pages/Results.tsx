import React, { useEffect, useMemo, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { ArrowRight, Check, Clock, X } from 'lucide-react';
import { apiJson } from '../lib/api';
import { currentTime } from '../lib/demo';
import { PageLoader } from '../components/ui/PageLoader';
import { TeamCrest } from '../components/ui/TeamCrest';
import { StatsBoard } from '../components/ui/StatsBoard';
import { getTeamCrest } from '../lib/teamLogo';
import { getDashboardStats, type DashboardStats } from '../lib/dashboardStats';
import { recommendationLabel, recommendationText } from '../lib/recommendations';
import type { Recommendation } from '../types/match';

/** Respuesta de /api/predictions/results: la sugerencia principal de cada partido. */
interface PickResult {
  match_id: number;
  competition: string;
  home_team: string;
  away_team: string;
  kickoff_at: string;
  published_at: string;
  home_score: number | null;
  away_score: number | null;
  status: 'won' | 'lost' | 'pending';
  pick: Pick<Recommendation, 'market' | 'label' | 'probability' | 'odd' | 'ev' | 'category' | 'bookmaker'>;
}

type View = 'finished' | 'pending';

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; rows: PickResult[]; stats: DashboardStats; loadedAt: number };

const COMPETITION: Record<string, string> = {
  PL: 'Premier League',
  PD: 'La Liga',
  SA: 'Serie A',
  BL1: 'Bundesliga',
  FL1: 'Ligue 1',
};

const time = (iso: string) => new Date(iso).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });

function dayLabel(iso: string): string {
  const label = new Date(iso).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Agrupa por día; terminados del más reciente al más antiguo, pendientes del más próximo. */
function groupByDay(rows: PickResult[], newestFirst: boolean) {
  const groups = new Map<string, { key: string; label: string; items: PickResult[] }>();
  const sorted = [...rows].sort((a, b) =>
    newestFirst ? b.kickoff_at.localeCompare(a.kickoff_at) : a.kickoff_at.localeCompare(b.kickoff_at),
  );
  for (const r of sorted) {
    const key = new Date(r.kickoff_at).toLocaleDateString('en-CA');
    if (!groups.has(key)) groups.set(key, { key, label: dayLabel(r.kickoff_at), items: [] });
    groups.get(key)!.items.push(r);
  }
  return [...groups.values()];
}

/** Equipo con escudo y, si ya terminó, su marcador; el ganador en negrita. */
const TeamScore: React.FC<{ name: string; score: number | null; won: boolean }> = ({ name, score, won }) => (
  <div className="flex items-center gap-2.5 min-w-0">
    <TeamCrest src={getTeamCrest(name)} name={name} size={26} rounded="lg" />
    <span
      className="min-w-0 flex-1 line-clamp-2 break-words"
      style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)', lineHeight: 1.35, fontWeight: won ? 600 : 500 }}
    >
      {name}
    </span>
    {score != null && (
      <span
        className="text-mono flex-shrink-0 w-5 text-right"
        style={{ color: won ? 'var(--text)' : 'var(--text-muted)', fontSize: 'var(--text-read-size)', fontWeight: won ? 700 : 500 }}
      >
        {score}
      </span>
    )}
  </div>
);

const Outcome: React.FC<{ row: PickResult; now: number }> = ({ row, now }) => {
  if (row.status === 'pending') {
    const started = new Date(row.kickoff_at).getTime() <= now;
    return (
      <span className="result-chip is-pending">
        <Clock size={13} aria-hidden /> {started ? 'Por confirmar' : 'Pendiente'}
      </span>
    );
  }
  const won = row.status === 'won';
  return (
    <span className={`result-chip ${won ? 'is-won' : 'is-lost'}`}>
      {won ? <Check size={13} aria-hidden /> : <X size={13} aria-hidden />}
      {won ? 'Acertada' : 'Fallada'}
    </span>
  );
};

/**
 * Fila de resultado con la misma retícula que Predicciones.
 * Escritorio: hora · equipos con marcador · sugerencia · cuota · resultado.
 * Móvil: hora + equipos arriba y, debajo, la sugerencia con su resultado.
 */
const ResultRow: React.FC<{ row: PickResult; now: number }> = ({ row, now }) => {
  const finished = row.home_score != null && row.away_score != null;
  const homeWon = finished && row.home_score! > row.away_score!;
  const awayWon = finished && row.away_score! > row.home_score!;
  const text = recommendationText(row.pick, row.home_team, row.away_team);
  const category = recommendationLabel[row.pick.category];
  const league = COMPETITION[row.competition] ?? row.competition;
  const statusText = row.status === 'won' ? 'acertada' : row.status === 'lost' ? 'fallada' : 'pendiente';

  const teams = (
    <div className="min-w-0 flex flex-col gap-1.5">
      <TeamScore name={row.home_team} score={row.home_score} won={homeWon} />
      <TeamScore name={row.away_team} score={row.away_score} won={awayWon} />
    </div>
  );
  const timeEl = (
    <span className="flex flex-col pt-1 min-w-0">
      <span className="text-mono" style={{ color: 'var(--text-muted)', fontSize: 'var(--text-control-size)' }}>
        {time(row.kickoff_at)}
      </span>
      <span className="text-meta truncate" title={league}>{row.competition}</span>
    </span>
  );

  return (
    <li
      className="match-list-row px-4 sm:px-5 py-3"
      aria-label={`${row.home_team} contra ${row.away_team}: ${text}, ${statusText}`}
    >
      {/* —— Escritorio / tablet —— */}
      <div className="result-row-grid hidden sm:grid items-center">
        {timeEl}
        {teams}
        <span className="min-w-0">
          <span className="block font-semibold truncate" style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)' }}>
            {text}
          </span>
          <span className="block text-meta truncate">
            {category} · <span className="text-mono">{row.pick.probability.toFixed(0)}%</span>
          </span>
        </span>
        <span
          className="text-mono text-center"
          style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)' }}
          title={row.pick.bookmaker ? `Cuota de ${row.pick.bookmaker}` : undefined}
        >
          {row.pick.odd.toFixed(2)}
        </span>
        <span className="flex justify-center">
          <Outcome row={row} now={now} />
        </span>
      </div>

      {/* —— Móvil —— */}
      <div className="flex sm:hidden flex-col gap-3 w-full">
        <div className="grid items-start gap-3" style={{ gridTemplateColumns: '3.25rem minmax(0, 1fr)' }}>
          {timeEl}
          {teams}
        </div>
        <div className="match-pick-strip">
          <span className="min-w-0">
            <span className="match-pick-strip__eyebrow">Sugerencia · {category}</span>
            <span className="match-pick-strip__text">
              {text}
              <span className="text-mono match-pick-strip__odd"> · cuota {row.pick.odd.toFixed(2)}</span>
            </span>
          </span>
          <Outcome row={row} now={now} />
        </div>
      </div>
    </li>
  );
};

export function Results() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadToken, setReloadToken] = useState(0);
  const [view, setView] = useState<View | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiJson<PickResult[]>('/api/predictions/results?limit=300', { signal: controller.signal }),
      getDashboardStats('all', controller.signal),
    ])
      .then(([rows, stats]) => {
        if (!controller.signal.aborted) setState({ status: 'ready', rows, stats, loadedAt: currentTime() });
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        console.error('[Results] Error al cargar resultados:', cause);
        setState({ status: 'error' });
      });
    return () => controller.abort();
  }, [reloadToken]);

  const rows = useMemo(() => (state.status === 'ready' ? state.rows : []), [state]);
  const finished = useMemo(() => rows.filter((r) => r.status !== 'pending'), [rows]);
  const pending = useMemo(() => rows.filter((r) => r.status === 'pending'), [rows]);
  // Sin terminados todavía, se abre en Pendientes para que la página no salga vacía.
  const activeView: View = view ?? (finished.length === 0 && pending.length > 0 ? 'pending' : 'finished');
  const visible = activeView === 'finished' ? finished : pending;
  const days = useMemo(() => groupByDay(visible, activeView === 'finished'), [visible, activeView]);
  const firstPending = pending.length
    ? [...pending].sort((a, b) => a.kickoff_at.localeCompare(b.kickoff_at))[0]
    : null;

  const retry = () => {
    setState({ status: 'loading' });
    setReloadToken((n) => n + 1);
  };

  return (
    <section className="flex flex-col gap-5 sm:gap-6 fade-in">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-4">
        <div className="min-w-0">
          <h1 className="text-page-title">Resultados</h1>
          <p className="text-meta mt-1.5 measure" style={{ fontSize: 'var(--text-control-size)' }}>
            La sugerencia de cada partido, publicada con su cuota antes de empezar y comparada con el
            marcador final.{' '}
            <NavLink to="/metodologia" className="link-action focus-ring rounded-sm whitespace-nowrap">
              Cómo la medimos
            </NavLink>
          </p>
        </div>
        {state.status === 'ready' && rows.length > 0 && (
          <div className="segmented" role="group" aria-label="Mostrar">
            {([
              ['finished', 'Terminados', finished.length],
              ['pending', 'Pendientes', pending.length],
            ] as const).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                className="segmented__btn"
                aria-pressed={activeView === id}
                onClick={() => setView(id)}
              >
                {label} <span className="text-mono" style={{ opacity: 0.7 }}>{count}</span>
              </button>
            ))}
          </div>
        )}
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
          <button type="button" className="btn-primary mt-3" onClick={retry}>
            Reintentar
          </button>
        </div>
      )}

      {state.status === 'ready' && (
        <>
          <StatsBoard stats={state.stats} />

          {rows.length === 0 && (
            <div className="empty-state">
              <p className="text-body" style={{ color: 'var(--text-muted)' }}>
                Todavía no hay sugerencias publicadas.
              </p>
              <p className="text-meta mt-2">
                Cada sugerencia se guarda con su cuota antes del partido y aparece aquí, marcada como
                acertada o fallada, cuando termina.
              </p>
              <NavLink to="/predictions" className="btn-primary mt-3 inline-flex">
                Ver próximos partidos
                <ArrowRight size={16} aria-hidden />
              </NavLink>
            </div>
          )}

          {rows.length > 0 && activeView === 'finished' && finished.length === 0 && (
            <div className="empty-state">
              <p className="text-body" style={{ color: 'var(--text-muted)' }}>Aún no hay sugerencias terminadas.</p>
              {firstPending && (
                <p className="text-meta mt-2">
                  La próxima se juega el {dayLabel(firstPending.kickoff_at).toLowerCase()} a las{' '}
                  {time(firstPending.kickoff_at)}.
                </p>
              )}
              <button type="button" className="btn-secondary mt-3" onClick={() => setView('pending')}>
                Ver pendientes
              </button>
            </div>
          )}

          {days.map((day) => (
            <section key={day.key} className="panel overflow-hidden" aria-label={day.label}>
              <div className="panel-band px-4 sm:px-5 py-2.5">
                <div className="result-row-grid hidden sm:grid items-center">
                  <h2
                    className="font-semibold min-w-0 truncate"
                    style={{ gridColumn: 'span 2', color: 'var(--text)', fontSize: 'var(--text-control-size)' }}
                  >
                    {day.label}{' '}
                    <span className="font-normal" style={{ color: 'var(--text-dim)' }}>
                      · {day.items.length} {day.items.length === 1 ? 'partido' : 'partidos'}
                    </span>
                  </h2>
                  <span className="text-eyebrow" aria-hidden>Sugerencia</span>
                  <span className="text-eyebrow text-center" aria-hidden>Cuota</span>
                  <span className="text-eyebrow text-center" aria-hidden>Resultado</span>
                </div>
                <h2 className="sm:hidden font-semibold" style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)' }}>
                  {day.label}{' '}
                  <span className="font-normal" style={{ color: 'var(--text-dim)' }}>
                    · {day.items.length} {day.items.length === 1 ? 'partido' : 'partidos'}
                  </span>
                </h2>
              </div>
              <ul className="flex flex-col">
                {day.items.map((row) => (
                  <ResultRow key={row.match_id} row={row} now={state.status === 'ready' ? state.loadedAt : 0} />
                ))}
              </ul>
            </section>
          ))}

          {rows.length > 0 && (
            <p className="text-meta">
              Cada sugerencia se publica antes del partido y no se modifica después. Solo cuenta la
              sugerencia principal de cada partido.
            </p>
          )}
        </>
      )}
    </section>
  );
}
