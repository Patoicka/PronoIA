import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowRight,
  ChevronRight,
  BarChart3,
  CheckCircle2,
  XCircle,
  Crosshair,
  Brain,
  Globe2,
  Shield,
  LineChart,
} from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { PageLoader } from '../components/ui/PageLoader';
import { useMatchParam } from '../lib/useMatchParam';
import type { Match } from '../types/match';
import { getLeagueMatches, peekLeagueMatches } from '../lib/matchesApi';
import { useAuth } from '../context/useAuth';
import {
  formatAccuracy,
  getDashboardStats,
  type DashboardStats,
  type DashboardStatsPeriod,
} from '../lib/dashboardStats';
import { MatchModal } from '../components/ui/MatchModal';
import { TeamCrest } from '../components/ui/TeamCrest';
import { LeagueMark } from '../components/ui/LeagueMark';
import { leaguesList } from '../data/leagues';
import { getModelBacktest, type ModelBacktest } from '../lib/modelBacktest';

const HERO_IMG = '/images/hero/portada.jpg';

const DASHBOARD_LEAGUES = leaguesList.map(({ name }) => name);

type Period = DashboardStatsPeriod;

function pickProb(m: Match): number {
  const mm = m.multiMarkets;
  if (!mm) return 0;
  if (m.pick === '1') return mm.win1;
  if (m.pick === '2') return mm.win2;
  return mm.draw;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const SPOTLIGHT_WINDOW_DAYS = 7;

/**
 * Partido destacado: el de mayor confianza entre los que aún no empiezan en los
 * próximos 7 días, sin equipos con pocos datos (cold start). Si la ventana está
 * vacía (parón de ligas), usa los 10 partidos más cercanos.
 */
function pickSpotlight(matches: Match[]): Match | null {
  const now = Date.now();
  const upcoming = matches
    .filter((m) => m.multiMarkets && m.featuresSource !== 'model_cold_start' && m.sortDate)
    .map((m) => ({ m, t: new Date(m.sortDate!).getTime() }))
    .filter(({ t }) => Number.isFinite(t) && t >= now)
    .sort((a, b) => a.t - b.t);
  if (!upcoming.length) return null;
  const inWindow = upcoming.filter(({ t }) => t <= now + SPOTLIGHT_WINDOW_DAYS * DAY_MS);
  const pool = (inWindow.length ? inWindow : upcoming.slice(0, 10)).map(({ m }) => m);
  return pool.reduce((best, m) => (pickProb(m) > pickProb(best) ? m : best));
}

/** Partidos de todas las ligas si ya están en caché (al volver a Inicio). */
function cachedDashboardMatches(): Match[] | null {
  const cached = DASHBOARD_LEAGUES.map((league) => peekLeagueMatches(league));
  return cached.every(Boolean) ? cached.flatMap((c) => c!.data) : null;
}

function formatPct(n: number): string {
  return `${n.toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
}

function formatMonthYear(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('es', { month: 'long', year: 'numeric' });
}

function formatMatchWhen(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return (
    d.toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' }) +
    ' · ' +
    d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })
  );
}

export const Dashboard: React.FC = () => {
  // Con sesión el back devuelve todos los pronósticos: al entrar o salir se recarga.
  const { token } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [allMatches, setAllMatches] = useState<Match[]>(() => cachedDashboardMatches() ?? []);
  const [loading, setLoading] = useState(() => cachedDashboardMatches() === null);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>('7d');
  const [dashboardStats, setDashboardStats] = useState<DashboardStats | null>(null);
  const [backtest, setBacktest] = useState<ModelBacktest | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getModelBacktest(controller.signal).then(setBacktest).catch(() => setBacktest(null));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const hasCached = cachedDashboardMatches() !== null;
    const load = async () => {
      if (!hasCached) setLoading(true);
      setError(null);
      try {
        const settled = await Promise.allSettled(
          DASHBOARD_LEAGUES.map((league) => getLeagueMatches(league, controller.signal)),
        );
        if (cancelled) return;

        const ok: Match[] = [];
        settled.forEach((r) => {
          if (r.status === 'fulfilled') ok.push(...r.value);
        });

        if (!ok.length) {
          if (hasCached) return;
          setAllMatches([]);
          setError('No se pudieron cargar las predicciones');
          return;
        }
        setAllMatches(ok);
      } catch (e: unknown) {
        if (cancelled || hasCached) return;
        setAllMatches([]);
        setError(e instanceof Error ? e.message : 'No se pudo conectar con el servidor');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [token]);

  useEffect(() => {
    if (location.hash !== '#metodologia') return;
    navigate('/metodologia', { replace: true });
  }, [location.hash, navigate]);

  useEffect(() => {
    let cancelled = false;
    getDashboardStats(period)
      .then((stats) => { if (!cancelled) setDashboardStats(stats); })
      .catch(() => { if (!cancelled) setDashboardStats(null); });
    return () => { cancelled = true; };
  }, [period]);

  const spotlight = useMemo(() => pickSpotlight(allMatches), [allMatches]);
  const { selected: selectedMatch, open: openMatch, close: closeMatch } = useMatchParam(allMatches);

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* —— Hero: altura por contenido, sin overflow que recorte el CTA —— */}
      <header className="fade-in relative full-bleed hero-compact" data-theme="dark" style={{ color: 'var(--text)' }}>
        <div className="absolute inset-0 z-0" style={{ background: 'var(--bg)' }} aria-hidden />

        <div
          className="pointer-events-none absolute inset-y-0 right-0 z-0 hidden sm:block overflow-hidden"
          style={{ width: 'min(62%, 43rem)' }}
          aria-hidden
        >
          <img
            src={HERO_IMG}
            alt=""
            className="h-full w-full"
            style={{
              objectFit: 'cover',
              /* Más presencia (~15%) sin perder rostro / K de la camiseta */
              objectPosition: '66% 10%',
              transform: 'scale(1.15)',
              transformOrigin: '72% 18%',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background: `
                linear-gradient(90deg, var(--bg) 0%, color-mix(in srgb, var(--bg) 70%, transparent) 12%, color-mix(in srgb, var(--bg) 25%, transparent) 32%, transparent 46%),
                linear-gradient(180deg, color-mix(in srgb, var(--bg) 12%, transparent) 0%, transparent 36%, color-mix(in srgb, var(--bg) 42%, transparent) 100%)
              `,
            }}
          />
        </div>

        <div
          className="absolute inset-0 z-0 sm:hidden"
          style={{
            backgroundImage: `url(${HERO_IMG})`,
            backgroundSize: 'cover',
            backgroundPosition: '70% 20%',
            opacity: 0.32,
          }}
          aria-hidden
        />
        <div
          className="absolute inset-0 z-0 sm:hidden"
          style={{
            background:
              'linear-gradient(180deg, color-mix(in srgb, var(--bg) 78%, transparent) 0%, color-mix(in srgb, var(--bg) 92%, transparent) 60%, var(--bg) 100%)',
          }}
          aria-hidden
        />

        <div className="relative z-10 full-bleed-inner" style={{ isolation: 'isolate' }}>
          <div style={{ maxWidth: '46rem' }}>
            <p className="text-eyebrow mb-2">
              Predicciones de fútbol
            </p>
            {/* Titular en Outfit, como el resto de páginas; Syne solo en la marca */}
            <h1
              className="mb-3"
              style={{
                fontSize: 'clamp(1.75rem, 1.35rem + 1.4vw, 2.375rem)', /* 28–38 px */
                lineHeight: 1.15,
                letterSpacing: '-0.02em',
                fontWeight: 700,
                color: 'var(--text)',
              }}
            >
              <span className="block sm:whitespace-nowrap">El fútbol tiene números.</span>
              <span className="block sm:whitespace-nowrap">
                <span className="text-brand" style={{ color: 'var(--brand)', letterSpacing: '-0.01em' }}>
                  Kronos
                </span>{' '}
                los interpreta.
              </span>
            </h1>
            <p
              className="mb-5"
              style={{
                color: 'var(--text-body)',
                maxWidth: '32rem',
                fontSize: 'clamp(0.9375rem, 1.1vw, 1.0625rem)',
                lineHeight: 1.5,
              }}
            >
              Modelos estadísticos e IA para leer probabilidades con claridad — sin ruido, con señal.
            </p>
            <NavLink to="/predictions" className="btn-primary">
              Explorar predicciones
              <ArrowRight size={16} aria-hidden />
            </NavLink>
          </div>
        </div>
      </header>

      {/* —— Kronos en números —— */}
      <div className="fade-in stagger-1">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
          <div>
            <h2 className="text-section">Kronos en números</h2>
            <p className="text-meta mt-1">
              Pronósticos publicados antes de partidos ya jugados en este periodo.
            </p>
          </div>
          <div className="segmented" role="group" aria-label="Periodo">
            {(
              [
                { id: 'today' as const, label: 'Hoy' },
                { id: '7d' as const, label: 'Últimos 7 días' },
                { id: '30d' as const, label: 'Últimos 30 días' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={period === p.id}
                onClick={() => setPeriod(p.id)}
                className="segmented__btn"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            icon={<BarChart3 size={24} strokeWidth={2} />}
            label="Predicciones"
            value={dashboardStats ? String(dashboardStats.totalPredictions) : '—'}
            hint={
              dashboardStats
                ? `${dashboardStats.evaluatedPredictions} evaluadas · ${dashboardStats.pendingPredictions} pendientes`
                : 'Sin datos'
            }
            tone="info"
          />
          <StatCard
            icon={<CheckCircle2 size={24} strokeWidth={2} />}
            label="Acertadas"
            value={dashboardStats ? String(dashboardStats.correctPredictions) : '—'}
            hint="Acertaron el resultado final"
            tone="success"
          />
          <StatCard
            icon={<XCircle size={24} strokeWidth={2} />}
            label="Fallidas"
            value={dashboardStats ? String(dashboardStats.incorrectPredictions) : '—'}
            hint="No acertaron el resultado final"
            tone="danger"
          />
          <StatCard
            icon={<Crosshair size={24} strokeWidth={2} />}
            label="Porcentaje de acierto"
            value={dashboardStats ? formatAccuracy(dashboardStats.accuracyPercentage) : '—'}
            hint={
              !dashboardStats
                ? 'Sin datos'
                : dashboardStats.evaluatedPredictions > 0
                  ? `Sobre ${dashboardStats.evaluatedPredictions} partidos terminados`
                  : 'Aún no hay partidos terminados'
            }
            tone="pick"
          />
        </div>

        {backtest && <BacktestNote backtest={backtest} />}
      </div>

      {/* —— Partido destacado —— */}
      <div className="fade-in stagger-2">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
          <div>
            <h2 className="text-section">Partido destacado</h2>
            <p className="text-meta mt-1">
              El pronóstico con mayor confianza de los próximos 7 días.
            </p>
          </div>
          <NavLink
            to={spotlight?.league ? `/predictions?league=${encodeURIComponent(spotlight.league)}` : '/predictions'}
            className="link-action focus-ring inline-flex items-center gap-1 min-h-[44px]"
            style={{ fontSize: 'var(--text-control-size)' }}
          >
            Ver todos los partidos
            <ArrowRight size={14} aria-hidden />
          </NavLink>
        </div>

        {loading && <PageLoader />}

        {!loading && error && (
          <div className="error-state">
            <p className="text-title" style={{ fontSize: 'var(--text-read-size)', marginBottom: '0.35rem' }}>
              No se pudieron cargar los partidos
            </p>
            <p className="text-meta">{error}</p>
          </div>
        )}

        {!loading && !error && spotlight && (
          <SpotlightCard match={spotlight} onOpen={() => openMatch(spotlight)} />
        )}

        {!loading && !error && !spotlight && (
          <div className="empty-state">
            <p className="text-meta">No hay predicciones disponibles ahora.</p>
          </div>
        )}
      </div>

      {/* —— Características —— */}
      <div
        id="metodologia"
        className="fade-in"
        style={{
          borderTop: '1px solid var(--line)',
          paddingTop: '2rem',
          paddingBottom: '1.5rem',
        }}
      >
        <div className="feature-row grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-7 lg:gap-0">
          {(
            [
              {
                icon: <LineChart size={22} strokeWidth={2} />,
                title: 'Modelos estadísticos',
                desc: 'Elo, ratings y análisis de datos.',
              },
              {
                icon: <Brain size={22} strokeWidth={2} />,
                title: 'Inteligencia artificial',
                desc: 'Modelos entrenados para evaluar información deportiva.',
              },
              {
                icon: <Globe2 size={22} strokeWidth={2} />,
                title: 'Cobertura de ligas',
                desc: 'Principales competiciones europeas disponibles.',
              },
              {
                icon: <Shield size={22} strokeWidth={2} />,
                title: 'Transparencia',
                desc: 'Probabilidades claras y metodología explicada.',
              },
            ] as const
          ).map((item) => (
            <div key={item.title} className="feature-item flex gap-3.5 px-1 lg:px-5">
              <span
                className="flex-shrink-0 rounded-full flex items-center justify-center"
                style={{
                  width: '2.75rem',
                  height: '2.75rem',
                  background: 'var(--surface)',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                }}
              >
                {item.icon}
              </span>
              <div className="min-w-0">
                <p
                  className="font-semibold mb-1"
                  style={{ color: 'var(--text)', fontSize: 'var(--text-read-size)' }}
                >
                  {item.title}
                </p>
                <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-control-size)', lineHeight: 1.45 }}>
                  {item.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <MatchModal
        isOpen={!!selectedMatch}
        onClose={closeMatch}
        match={selectedMatch}
      />
    </section>
  );
};

const BacktestNote: React.FC<{ backtest: ModelBacktest }> = ({ backtest }) => {
  const since = formatMonthYear(backtest.from);
  return (
    <div
      className="panel mt-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 px-5 py-4"
    >
      <p
        className="text-mono font-bold flex-shrink-0"
        style={{ fontSize: '1.625rem', color: 'var(--text)', letterSpacing: '-0.02em' }}
      >
        {formatPct(backtest.accuracy)}
      </p>
      <div className="min-w-0 flex-1">
        <p className="font-semibold" style={{ color: 'var(--text)', fontSize: 'var(--text-read-size)' }}>
          Acierto histórico del resultado final
        </p>
        <p className="text-meta mt-0.5 measure" style={{ lineHeight: 1.5, fontSize: 'var(--text-control-size)' }}>
          Probado en {backtest.matches.toLocaleString('es')} partidos
          {since ? ` jugados desde ${since}` : ''} que el modelo no vio al entrenar
          {backtest.baselineAccuracy != null
            ? `. Elegir siempre al equipo local acierta un ${formatPct(backtest.baselineAccuracy)}.`
            : '.'}
        </p>
      </div>
      <NavLink
        to="/metodologia"
        className="link-action focus-ring inline-flex items-center gap-1 flex-shrink-0 min-h-[44px]"
        style={{ fontSize: 'var(--text-control-size)' }}
      >
        Cómo lo medimos
        <ArrowRight size={14} aria-hidden />
      </NavLink>
    </div>
  );
};

const StatCard: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  tone?: 'info' | 'success' | 'muted' | 'pick' | 'danger';
}> = ({ icon, label, value, hint, tone = 'info' }) => {
  // Verde solo para aciertos y rojo para fallos; el resto, neutro.
  const [iconColor, iconBg] =
    tone === 'success'
      ? ['var(--value)', 'var(--value-bg)']
      : tone === 'danger'
        ? ['var(--danger)', 'var(--danger-bg)']
        : tone === 'pick'
          ? ['var(--pick-text)', 'var(--pick-soft)']
          : ['var(--text-muted)', 'var(--surface-2)'];

  return (
    <div
      className="panel flex items-center gap-4 px-5 py-5"
      style={{ minHeight: '7.75rem' }}
    >
      <span
        className="flex-shrink-0 w-13 h-13 rounded-full flex items-center justify-center"
        style={{
          width: '3.25rem',
          height: '3.25rem',
          background: iconBg,
          color: iconColor,
        }}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p
          className="font-semibold mb-1 truncate"
          style={{ fontSize: 'var(--text-control-size)', color: 'var(--text-muted)' }}
        >
          {label}
        </p>
        <p
          className="text-mono font-bold"
          style={{
            fontSize: '1.875rem',
            lineHeight: 1.05,
            color: 'var(--text)',
            letterSpacing: '-0.03em',
          }}
        >
          {value}
        </p>
        <p className="mt-1.5 truncate" style={{ color: 'var(--text-dim)', fontSize: 'var(--text-meta-size)' }}>
          {hint}
        </p>
      </div>
    </div>
  );
};

const SpotlightCard: React.FC<{ match: Match; onOpen: () => void }> = ({ match, onOpen }) => {
  const mm = match.multiMarkets!;
  const picks = [
    { key: '1', label: 'Local', value: mm.win1 },
    { key: 'X', label: 'Empate', value: mm.draw },
    { key: '2', label: 'Visita', value: mm.win2 },
  ] as const;
  const topValue = Math.max(mm.win1, mm.draw, mm.win2);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="card focus-ring w-full text-left transition-colors"
      style={{
        cursor: 'pointer',
        padding: '1.5rem 1.6rem',
        minHeight: '10.5rem',
      }}
    >
      <div className="flex flex-col lg:flex-row lg:items-center gap-5 lg:gap-0">
        {/* Meta + logo de liga */}
        <div className="lg:w-[24%] lg:max-w-[14.5rem] flex-shrink-0">
          <div
            className="flex items-center gap-3.5 lg:border-r lg:pr-6"
            style={{ borderColor: 'var(--border)' }}
          >
            <LeagueMark league={match.league ?? ''} size={48} />
            <div className="min-w-0">
              <p
                className="font-semibold truncate"
                style={{ color: 'var(--text)', fontSize: '1rem' }}
              >
                {match.league ?? 'Liga'}
              </p>
              <p className="mt-1" style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
                {formatMatchWhen(match.sortDate)}
              </p>
              {match.matchday != null && (
                <p className="mt-0.5" style={{ color: 'var(--text-dim)', fontSize: '0.8125rem' }}>
                  Jornada {match.matchday}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Enfrentamiento: escudo arriba, nombre abajo */}
        <div className="flex-1 min-w-0 flex items-center justify-center gap-5 sm:gap-8 px-1 lg:px-6">
          <div className="flex flex-col items-center gap-3 min-w-0 flex-1">
            <TeamCrest src={match.homeLogo} name={match.home} size={68} rounded="lg" />
            <span
              className="font-semibold truncate text-center w-full"
              style={{ color: 'var(--text)', fontSize: 'clamp(0.875rem, 1.2vw, 1rem)' }}
            >
              {match.home}
            </span>
          </div>
          <span
            className="text-mono font-bold flex-shrink-0 self-center"
            style={{
              color: 'var(--text-dim)',
              fontSize: '0.8125rem',
              letterSpacing: '0.1em',
              marginBottom: '1.75rem',
            }}
          >
            VS
          </span>
          <div className="flex flex-col items-center gap-3 min-w-0 flex-1">
            <TeamCrest src={match.awayLogo} name={match.away} size={68} rounded="lg" />
            <span
              className="font-semibold truncate text-center w-full"
              style={{ color: 'var(--text)', fontSize: 'clamp(0.875rem, 1.2vw, 1rem)' }}
            >
              {match.away}
            </span>
          </div>
        </div>

        {/* Pronóstico */}
        <div className="lg:w-[30%] lg:min-w-[15.5rem] flex-shrink-0 flex items-center gap-3 lg:pl-5">
          <div
            className="hidden lg:block self-stretch w-px flex-shrink-0"
            style={{ background: 'var(--border)' }}
          />
          <div className="flex-1 min-w-0">
            <p
              className="uppercase font-bold tracking-wider mb-2.5"
              style={{ fontSize: 'var(--text-label-size)', color: 'var(--text-muted)' }}
            >
              Nuestra predicción
            </p>
            <div className="flex gap-2">
              {picks.map((p) => {
                const active = p.value === topValue;
                return (
                  <div
                    key={p.key}
                    className="flex-1 text-center px-2 py-2.5"
                    style={{
                      background: active ? 'var(--pick)' : 'var(--surface)',
                      border: `1px solid ${active ? 'var(--pick)' : 'var(--border)'}`,
                      borderRadius: '0.625rem',
                      minHeight: '3.75rem',
                    }}
                  >
                    <p
                      className="text-mono font-bold"
                      style={{
                        fontSize: 'clamp(1.05rem, 1.4vw, 1.2rem)',
                        lineHeight: 1.1,
                        color: active ? 'var(--pick-fg)' : 'var(--text)',
                        letterSpacing: '-0.02em',
                      }}
                    >
                      {p.value.toFixed(0)}%
                    </p>
                    <p
                      className="mt-1.5 font-semibold"
                      style={{
                        fontSize: 'var(--text-label-size)',
                        color: active ? 'var(--pick-fg-muted)' : 'var(--text-muted)',
                      }}
                    >
                      {p.label}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
          <ChevronRight
            size={20}
            className="flex-shrink-0 hidden sm:block"
            style={{ color: 'var(--text-dim)' }}
            aria-hidden
          />
        </div>
      </div>
    </button>
  );
};
