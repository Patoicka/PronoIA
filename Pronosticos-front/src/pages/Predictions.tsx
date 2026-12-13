import React, { useState, useEffect, useMemo } from 'react';
import { ArrowRight, Calendar, ChevronDown, Lock } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { leaguesList } from '../data/leagues';
import type { Match } from '../types/match';
import { getLeagueMatches, peekLeagueMatches } from '../lib/matchesApi';
import {
  buildRoundOptions,
  groupMatchesByDate,
  matchesForRound,
  pickDefaultRound,
} from '../lib/matchRounds';
import { LeagueTabs } from '../components/ui/LeagueTabs';
import { MatchCard } from '../components/ui/MatchCard';
import { MatchModal } from '../components/ui/MatchModal';
import { MatchRoundNav } from '../components/ui/MatchRoundNav';
import { PageLoader } from '../components/ui/PageLoader';
import { useMatchParam } from '../lib/useMatchParam';
import { useAuth } from '../context/useAuth';
import { matchValues } from '../lib/value';


const DEFAULT_LEAGUE = 'Premier League';

function resolveLeague(param: string | null): string {
  if (param && leaguesList.some((l) => l.name === param)) return param;
  if (leaguesList.some((l) => l.name === DEFAULT_LEAGUE)) return DEFAULT_LEAGUE;
  return leaguesList[0].name;
}

type SortMode = 'date' | 'conf' | 'value';

/** Mayor valor esperado del partido; sin cuotas va al final. */
function maxValue(m: Match): number {
  const evs = Object.values(matchValues(m)).map((v) => v.ev);
  return evs.length ? Math.max(...evs) : Number.NEGATIVE_INFINITY;
}

export const Predictions: React.FC = () => {
  const navigate = useNavigate();
  const { user, token, openAuth } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedLeague = resolveLeague(searchParams.get('league'));
  // Resultado de la última descarga; la caché del módulo cubre lo ya visitado.
  const [fetched, setFetched] = useState<{
    league: string;
    /** Sesión con la que se descargó: al entrar o salir se vuelve a pedir. */
    session: string | null;
    matches: Match[];
    error: string | null;
  } | null>(null);
  const [roundKey, setRoundKey] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('date');
  const [reloadToken, setReloadToken] = useState(0);

  const selectLeague = (name: string) => {
    setRoundKey(null);
    setSearchParams(name === DEFAULT_LEAGUE ? {} : { league: name }, { replace: true });
  };

  // Liga ya visitada: se pinta al instante desde la caché; si está vieja se
  // refresca en segundo plano sin loader.
  const cached = peekLeagueMatches(selectedLeague);
  const current = fetched?.league === selectedLeague && fetched.session === token ? fetched : null;
  const matches = useMemo(
    () => current?.matches ?? cached?.data ?? [],
    [current, cached?.data],
  );
  const error = current?.error ?? null;
  const loading = !current && !cached;
  const cachedFresh = cached?.fresh ?? false;
  const hasCached = cached !== null;

  useEffect(() => {
    if (cachedFresh) return;
    let cancelled = false;
    const controller = new AbortController();
    getLeagueMatches(selectedLeague, controller.signal)
      .then((data) => {
        if (!cancelled) setFetched({ league: selectedLeague, session: token, matches: data, error: null });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : 'Error desconocido';
        console.error('[Predictions] Error al cargar partidos:', msg, e);
        // Con datos en pantalla, un refresco fallido no los borra.
        if (!hasCached) setFetched({ league: selectedLeague, session: token, matches: [], error: msg });
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [selectedLeague, reloadToken, cachedFresh, hasCached, token]);

  const { selected: selectedMatch, open: openMatch, close: closeMatch } = useMatchParam(matches);

  const rounds = useMemo(() => buildRoundOptions(matches), [matches]);
  const lockedCount = useMemo(() => matches.filter((m) => m.locked).length, [matches]);

  const effectiveRoundKey = roundKey && rounds.some((r) => r.key === roundKey)
    ? roundKey : pickDefaultRound(rounds, matches);

  const activeRound = useMemo(
    () => rounds.find((r) => r.key === effectiveRoundKey) ?? null,
    [rounds, effectiveRoundKey],
  );

  /** Jornada ancla (actual/próxima con partidos) — solo para etiquetas contextuales. */
  const anchorRoundKey = useMemo(
    () => (rounds.length ? pickDefaultRound(rounds, matches) : null),
    [rounds, matches],
  );

  const roundMatches = useMemo(() => {
    const list = matchesForRound(matches, activeRound);
    if (sortMode === 'conf') {
      return [...list].sort((a, b) => (b.conf ?? 0) - (a.conf ?? 0));
    }
    if (sortMode === 'value') {
      return [...list].sort((a, b) => maxValue(b) - maxValue(a));
    }
    return [...list].sort((a, b) => (a.sortDate ?? '').localeCompare(b.sortDate ?? ''));
  }, [matches, activeRound, sortMode]);

  const dateGroups = useMemo(() => groupMatchesByDate(roundMatches), [roundMatches]);

  const goMetodologia = () => {
    navigate('/metodologia');
  };

  const goAdjacentRound = (dir: 1 | -1) => {
    if (!rounds.length || !effectiveRoundKey) return;
    const i = rounds.findIndex((r) => r.key === effectiveRoundKey);
    const next = rounds[i + dir];
    if (next) setRoundKey(next.key);
  };

  return (
    <section className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-title mb-0.5" style={{ fontSize: '1.5rem' }}>
            Predicciones
          </h1>
          <p className="text-meta" style={{ maxWidth: '36rem', color: 'var(--text-muted)' }}>
            Pronósticos de fútbol por liga, basados en modelos estadísticos e inteligencia artificial.
          </p>
        </div>
        <button
          type="button"
          onClick={goMetodologia}
          className="inline-flex items-center gap-1 text-meta font-semibold focus-ring"
          style={{ color: 'var(--accent)', borderRadius: 'var(--radius-sm)' }}
        >
          Cómo funcionan las predicciones
          <ArrowRight size={12} />
        </button>
      </div>

      <LeagueTabs
        leagues={leaguesList}
        selected={selectedLeague}
        onSelect={selectLeague}
        variant="underline"
      />

      {loading && <PageLoader />}

      {!loading && !error && !user && lockedCount > 0 && (
        <div
          className="flex items-center justify-between gap-3 flex-wrap px-4 py-3"
          style={{
            background: 'var(--accent-bg)',
            border: '1px solid var(--accent-border)',
            borderRadius: '0.75rem',
          }}
        >
          <p className="text-sm flex items-center gap-2" style={{ color: 'var(--text)' }}>
            <Lock size={14} style={{ color: 'var(--accent)' }} aria-hidden />
            Sin cuenta ves los {matches.length - lockedCount} partidos más próximos de {matches.length} en{' '}
            {selectedLeague}. Crea una cuenta gratis para ver el resto.
          </p>
          <button
            type="button"
            className="focus-ring text-sm font-bold"
            style={{ color: 'var(--accent)' }}
            onClick={() =>
              openAuth({ register: true, reason: 'Crea tu cuenta gratis para ver todos los pronósticos.' })
            }
          >
            Crear cuenta gratis
          </button>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {!loading && !error && rounds.length > 0 && (
          <div className="predictions-round-bar">
            <div className="predictions-round-bar__center">
              <MatchRoundNav
                rounds={rounds}
                selectedKey={effectiveRoundKey}
                onSelect={setRoundKey}
                anchorKey={anchorRoundKey}
              />
            </div>
            <label className="predictions-round-bar__sort relative">
              <span className="sr-only">Ordenar partidos</span>
              <Calendar
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
                aria-hidden
              />
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="field-input select-input !pl-8 !pr-8"
                style={{
                  height: '2.5rem',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: 'var(--text-muted)',
                  background: 'var(--surface)',
                }}
              >
                <option value="date">Ordenar por fecha</option>
                <option value="conf">Mayor confianza</option>
                <option value="value">Mayor valor</option>
              </select>
              <ChevronDown
                size={14}
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
                aria-hidden
              />
            </label>
          </div>
        )}

        {!loading && error && (
          <div className="error-state">
            <p className="text-title" style={{ fontSize: '0.95rem', marginBottom: '0.35rem' }}>
              No se pudo cargar la información
            </p>
            <p className="text-meta" style={{ color: 'var(--text-muted)' }}>
              {error}
            </p>
            <button
              type="button"
              className="btn-primary mt-3"
              style={{ height: '2.25rem', paddingInline: '1rem', fontSize: '0.8125rem' }}
              onClick={() => {
                setFetched(null);
                setReloadToken((n) => n + 1);
              }}
            >
              Reintentar
            </button>
          </div>
        )}

        {!loading && !error && matches.length === 0 && (
          <div className="empty-state">
            <p className="text-body" style={{ color: 'var(--text-muted)' }}>
              No hay partidos disponibles para {selectedLeague}.
            </p>
            <p className="text-meta mt-2">Prueba otra liga en las pestañas de arriba.</p>
          </div>
        )}

        {!loading && !error && matches.length > 0 && roundMatches.length === 0 && (
          <div className="empty-state">
            <p className="text-body" style={{ color: 'var(--text-muted)' }}>
              No hay partidos en {activeRound?.label ?? 'esta jornada'}.
            </p>
            <div className="flex flex-wrap justify-center gap-2 mt-3">
              <button
                type="button"
                className="focus-ring px-3 py-1.5 text-meta font-semibold"
                style={{
                  borderRadius: '0.5rem',
                  border: '1px solid var(--border)',
                  color: 'var(--text-muted)',
                  background: 'var(--surface)',
                }}
                onClick={() => goAdjacentRound(-1)}
                disabled={!rounds.length || rounds.findIndex((r) => r.key === effectiveRoundKey) <= 0}
              >
                Jornada anterior
              </button>
              <button
                type="button"
                className="focus-ring px-3 py-1.5 text-meta font-semibold"
                style={{
                  borderRadius: '0.5rem',
                  border: '1px solid var(--accent-border)',
                  color: 'var(--accent)',
                  background: 'var(--accent-bg)',
                }}
                onClick={() => goAdjacentRound(1)}
                disabled={
                  !rounds.length ||
                  rounds.findIndex((r) => r.key === effectiveRoundKey) >= rounds.length - 1
                }
              >
                Jornada siguiente
              </button>
            </div>
          </div>
        )}

        {!loading &&
          !error &&
          dateGroups.map((group) => (
            <div
              key={group.key}
              className="surface-depth overflow-hidden"
              style={{ borderRadius: '0.875rem' }}
            >
              <div
                className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3"
                style={{ borderBottom: '1px solid rgba(120, 150, 210, 0.14)' }}
              >
                <h2 className="font-semibold" style={{ color: 'var(--text)', fontSize: '0.9375rem' }}>
                  {group.label}
                </h2>
                <span className="text-meta text-mono" style={{ color: 'var(--text-muted)' }}>
                  {group.items.length} {group.items.length === 1 ? 'partido' : 'partidos'}
                </span>
              </div>
              <div className="flex flex-col">
                {group.items.map((m, i) => (
                  <MatchCard
                    key={`${group.key}-${m.home}-${m.away}-${m.sortDate ?? i}`}
                    match={m}
                    index={i}
                    hideDateInMeta
                    onClick={() => openMatch(m)}
                  />
                ))}
              </div>
            </div>
          ))}
      </div>

      <MatchModal
        isOpen={!!selectedMatch}
        onClose={closeMatch}
        match={selectedMatch}
      />
    </section>
  );
};
