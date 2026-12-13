import React, { useState, useEffect, useMemo } from 'react';
import { Lock } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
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
import { bestValue, matchValues } from '../lib/value';
import { ValueBadge } from '../components/ui/ValueBadge';

const DEFAULT_LEAGUE = 'Premier League';

function resolveLeague(param: string | null): string {
  if (param && leaguesList.some((l) => l.name === param)) return param;
  if (leaguesList.some((l) => l.name === DEFAULT_LEAGUE)) return DEFAULT_LEAGUE;
  return leaguesList[0].name;
}

type SortMode = 'date' | 'conf' | 'value';

const SORT_OPTIONS: { id: SortMode; label: string }[] = [
  { id: 'date', label: 'Fecha' },
  { id: 'conf', label: 'Confianza' },
  { id: 'value', label: 'Valor' },
];

const SORT_TITLE: Record<SortMode, string> = {
  date: 'por fecha',
  conf: 'por confianza',
  value: 'por valor',
};

const byDate = (a: Match, b: Match) => (a.sortDate ?? '').localeCompare(b.sortDate ?? '');

export const Predictions: React.FC = () => {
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
  /** «Valor» estaba activo y dejó de haber partidos con valor: se volvió a «Fecha». */
  const [valueFellBack, setValueFellBack] = useState(false);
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

  const baseRoundMatches = useMemo(() => matchesForRound(matches, activeRound), [matches, activeRound]);

  /**
   * «Valor» solo tiene sentido si algún partido llega a valor medio (mismos umbrales
   * de lib/value.ts). Si no, el botón se deshabilita y se explica por qué.
   */
  const valueState = useMemo(() => {
    if (baseRoundMatches.some((m) => bestValue(m) !== null)) return { available: true, reason: '' };
    const anyOdds = baseRoundMatches.some((m) => Object.keys(matchValues(m)).length > 0);
    return {
      available: false,
      reason: anyOdds
        ? 'Ningún partido alcanza valor medio en esta jornada.'
        : 'Sin cuotas para calcular valor en esta jornada.',
    };
  }, [baseRoundMatches]);

  const ready = !loading && !error;

  // Al cambiar de liga o jornada con «Valor» activo y sin partidos con valor: vuelve a «Fecha».
  if (ready && matches.length > 0 && sortMode === 'value' && !valueState.available) {
    setSortMode('date');
    setValueFellBack(true);
  }

  const chooseSort = (mode: SortMode) => {
    setSortMode(mode);
    setValueFellBack(false);
  };

  const roundMatches = useMemo(() => {
    const list = [...baseRoundMatches];
    if (sortMode === 'conf') {
      return list.sort((a, b) => (b.conf ?? 0) - (a.conf ?? 0) || byDate(a, b));
    }
    if (sortMode === 'value') {
      // Primero los que tienen valor (mayor valor esperado arriba); después el resto por fecha.
      const ev = (m: Match) => bestValue(m)?.value.ev ?? null;
      return list.sort((a, b) => {
        const ea = ev(a);
        const eb = ev(b);
        if (ea != null && eb != null) return eb - ea;
        if (ea != null) return -1;
        if (eb != null) return 1;
        return byDate(a, b);
      });
    }
    return list.sort(byDate);
  }, [baseRoundMatches, sortMode]);

  // «Fecha» agrupa por día; «Confianza» y «Valor» ordenan toda la jornada en una sola lista.
  const groups = useMemo(
    () =>
      sortMode === 'date'
        ? groupMatchesByDate(roundMatches).map((g) => ({ ...g, showDate: false }))
        : [
            {
              key: `all-${sortMode}`,
              label: `${activeRound?.label ?? 'Jornada'} · ordenada ${SORT_TITLE[sortMode]}`,
              items: roundMatches,
              showDate: true,
            },
          ],
    [roundMatches, sortMode, activeRound],
  );

  const goAdjacentRound = (dir: 1 | -1) => {
    if (!rounds.length || !effectiveRoundKey) return;
    const i = rounds.findIndex((r) => r.key === effectiveRoundKey);
    const next = rounds[i + dir];
    if (next) setRoundKey(next.key);
  };

  return (
    <section className="fade-in flex flex-col gap-5 sm:gap-6">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-4">
        <div className="min-w-0">
          <h1 className="text-page-title">Predicciones</h1>
          <p className="text-meta mt-1.5 measure" style={{ fontSize: 'var(--text-control-size)' }}>
            Probabilidades publicadas antes de cada partido.{' '}
            <Link to="/metodologia" className="link-action focus-ring rounded-sm whitespace-nowrap">
              Cómo funcionan
            </Link>
          </p>
        </div>
        <div className="flex flex-col items-stretch sm:items-end gap-1.5 w-full sm:w-auto">
          <div className="segmented" role="group" aria-label="Ordenar partidos">
            {SORT_OPTIONS.map((o) => {
              const off = o.id === 'value' && ready && !valueState.available;
              return (
                <button
                  key={o.id}
                  type="button"
                  className="segmented__btn"
                  aria-pressed={sortMode === o.id}
                  disabled={off}
                  aria-describedby={off ? 'sort-value-note' : undefined}
                  onClick={() => chooseSort(o.id)}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
          <p id="sort-value-note" aria-live="polite" className="text-meta sm:text-right sm:max-w-[22rem]">
            {ready && !valueState.available
              ? `${valueFellBack ? 'Orden por valor no disponible; se muestra por fecha. ' : 'Valor: '}${valueState.reason}`
              : ''}
          </p>
        </div>
      </header>

      <div className="predictions-toolbar">
        <div className="min-w-0 max-w-full">
          <LeagueTabs leagues={leaguesList} selected={selectedLeague} onSelect={selectLeague} />
        </div>
        {ready && rounds.length > 0 && (
          <MatchRoundNav
            rounds={rounds}
            selectedKey={effectiveRoundKey}
            onSelect={setRoundKey}
            anchorKey={anchorRoundKey}
          />
        )}
      </div>

      {loading && <PageLoader />}

      {ready && !user && lockedCount > 0 && (
        <div className="panel flex items-center justify-between gap-3 flex-wrap px-4 sm:px-5 py-3">
          <p className="flex items-center gap-2.5 min-w-0" style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)' }}>
            <Lock size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} aria-hidden />
            <span>
              Sin cuenta ves los {matches.length - lockedCount} partidos más próximos de {matches.length} en{' '}
              {selectedLeague}. Crea una cuenta gratis para ver el resto.
            </span>
          </p>
          <button
            type="button"
            className="btn-primary"
            onClick={() =>
              openAuth({ register: true, reason: 'Crea tu cuenta gratis para ver todos los pronósticos.' })
            }
          >
            Crear cuenta gratis
          </button>
        </div>
      )}

      {!loading && error && (
        <div className="error-state">
          <p className="text-title mb-1">No se pudo cargar la información</p>
          <p className="text-meta">{error}</p>
          <button
            type="button"
            className="btn-primary mt-4"
            onClick={() => {
              setFetched(null);
              setReloadToken((n) => n + 1);
            }}
          >
            Reintentar
          </button>
        </div>
      )}

      {ready && matches.length === 0 && (
        <div className="empty-state">
          <p className="text-body">No hay partidos disponibles para {selectedLeague}.</p>
          <p className="text-meta mt-2">Prueba otra liga en las pestañas de arriba.</p>
        </div>
      )}

      {ready && matches.length > 0 && (
        <div className="flex flex-col gap-5 min-w-0">
          {/* Leyenda breve; el detalle está en «Cómo funcionan» */}
          <p className="flex flex-wrap items-center gap-x-5 gap-y-2 text-meta" style={{ color: 'var(--text-muted)' }}>
            <span className="inline-flex items-center gap-2">
              <span className="legend-pick" aria-hidden>
                53%
              </span>
              Elección del modelo
            </span>
            <span className="inline-flex items-center gap-2">
              <ValueBadge value={{ level: 'high', ev: 0.12 }} />
              Valor según la cuota
            </span>
          </p>
            {roundMatches.length === 0 && (
              <div className="empty-state">
                <p className="text-body">No hay partidos en {activeRound?.label ?? 'esta jornada'}.</p>
                <div className="flex flex-wrap justify-center gap-2 mt-4">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => goAdjacentRound(-1)}
                    disabled={!rounds.length || rounds.findIndex((r) => r.key === effectiveRoundKey) <= 0}
                  >
                    Jornada anterior
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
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

            {groups.map((group) => (
              <section key={group.key} className="panel overflow-hidden" aria-label={group.label}>
                <div className="panel-band px-4 sm:px-5 py-2.5">
                  {/* Escritorio: misma plantilla que las filas para alinear 1 · X · 2 */}
                  <div className="match-row-grid hidden sm:grid items-center">
                    <h2 className="font-semibold min-w-0 truncate" style={{ gridColumn: 'span 2', color: 'var(--text)', fontSize: 'var(--text-control-size)' }}>
                      {group.label}{' '}
                      <span className="font-normal" style={{ color: 'var(--text-dim)' }}>
                        · {group.items.length} {group.items.length === 1 ? 'partido' : 'partidos'}
                      </span>
                    </h2>
                    {['1', 'X', '2'].map((k) => (
                      <span key={k} className="text-eyebrow text-center" aria-hidden>{k}</span>
                    ))}
                    <span className="over-col text-eyebrow justify-center whitespace-nowrap" aria-hidden title="Más de 2.5 goles">+2.5 goles</span>
                  </div>
                  <h2 className="sm:hidden font-semibold" style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)' }}>
                    {group.label}{' '}
                    <span className="font-normal" style={{ color: 'var(--text-dim)' }}>
                      · {group.items.length} {group.items.length === 1 ? 'partido' : 'partidos'}
                    </span>
                  </h2>
                </div>
                <div className="flex flex-col">
                  {group.items.map((m, i) => (
                    <MatchCard
                      key={`${group.key}-${m.home}-${m.away}-${m.sortDate ?? i}`}
                      match={m}
                      index={i}
                      showDate={group.showDate}
                      onClick={() => openMatch(m)}
                    />
                  ))}
                </div>
              </section>
            ))}
        </div>
      )}

      <MatchModal
        isOpen={!!selectedMatch}
        onClose={closeMatch}
        match={selectedMatch}
      />
    </section>
  );
};
