import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Lock } from 'lucide-react';
import { getTeamLogo } from '../../lib/teamLogo';
import type { Match } from '../../types/match';
import { uniqueTopPick } from '../../lib/matchRounds';
import { TeamCrest } from './TeamCrest';
import { LeagueMark } from './LeagueMark';
import { humanStageLabel } from '../../lib/stageLabel';
import { useAuth } from '../../context/useAuth';
import { AiAnalysis } from './AiAnalysis';
import { ValueBadge } from './ValueBadge';
import { matchValues, type ValueOutcome } from '../../lib/value';
import { recommendationLabel, recommendationText } from '../../lib/recommendations';
import { MarketTable, type MarketGroup } from './MarketTable';

interface MatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  match: Match | null;
}

type TabId = 'summary' | 'options' | 'team';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Explicación breve bajo un encabezado de mercado: sin jerga de apuestas. */
const Hint: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-meta" style={{ color: 'var(--text-dim)', lineHeight: 1.5 }}>
    {children}
  </p>
);

/** Título de sección dentro del modal. */
const SectionTitle: React.FC<{ children: React.ReactNode; aside?: React.ReactNode }> = ({ children, aside }) => (
  <div className="flex items-center justify-between gap-2 flex-wrap">
    <h3 className="text-eyebrow" style={{ fontSize: 'var(--text-meta-size)' }}>{children}</h3>
    {aside}
  </div>
);

const CompareRow: React.FC<{
  label: string;
  left: number;
  right: number;
  format: (v: number) => string;
}> = ({ label, left, right, format }) => {
  const total = left + right;
  const leftPct = total > 0 ? (left / total) * 100 : 50;
  const leftWins = left >= right;
  return (
    <div className="rounded-[var(--radius-md)] p-3" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
      <div className="flex justify-between items-center mb-2">
        <span className="font-semibold text-mono" style={{ color: leftWins ? 'var(--text)' : 'var(--text-muted)' }}>
          {format(left)}
        </span>
        <span className="text-eyebrow">{label}</span>
        <span className="font-semibold text-mono" style={{ color: !leftWins ? 'var(--text)' : 'var(--text-muted)' }}>
          {format(right)}
        </span>
      </div>
      <div className="flex h-1.5 rounded-full overflow-hidden gap-0.5" style={{ background: 'var(--track)' }}>
        <div className="h-full rounded-full" style={{ width: `${leftPct}%`, background: leftWins ? 'var(--pick)' : 'var(--text-dim)' }} />
        <div className="h-full rounded-full" style={{ width: `${100 - leftPct}%`, background: !leftWins ? 'var(--pick)' : 'var(--text-dim)' }} />
      </div>
    </div>
  );
};

function pickMeta(match: Match) {
  const mm = match.multiMarkets;
  if (!mm) return null;
  if (match.pick === '1') {
    return {
      label: `Gana ${match.home}`,
      code: '1',
      prob: mm.win1,
      odd: match.oddsRaw?.home,
    };
  }
  if (match.pick === '2') {
    return {
      label: `Gana ${match.away}`,
      code: '2',
      prob: mm.win2,
      odd: match.oddsRaw?.away,
    };
  }
  return {
    label: 'Empate',
    code: 'X',
    prob: mm.draw,
    odd: match.oddsRaw?.draw,
  };
}

/** El scroll real de la app vive en #app (Layout), no en window/body. */
function getScrollRoot(): HTMLElement {
  return (document.getElementById('app') as HTMLElement | null) ?? document.documentElement;
}

export const MatchModal: React.FC<MatchModalProps> = (props) =>
  props.isOpen && props.match ? <OpenMatchModal key={props.match.id} {...props} /> : null;

const OpenMatchModal: React.FC<MatchModalProps> = ({ isOpen, onClose, match }) => {
  const { user, openAuth } = useAuth();
  const [tab, setTab] = useState<TabId>('summary');
  const bodyRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);
  const scrollYRef = useRef(0);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    previouslyFocused.current = document.activeElement as HTMLElement | null;
    const scrollRoot = getScrollRoot();
    scrollYRef.current = scrollRoot.scrollTop;

    scrollRoot.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 40);

    const onKey = (e: KeyboardEvent) => {
      // Con el modal de acceso abierto encima, el teclado es suyo.
      if (document.querySelector('.auth-panel')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const nodes = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true',
      );
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKey);
      scrollRoot.style.overflow = '';
      document.body.style.overflow = '';
      scrollRoot.scrollTop = scrollYRef.current;
      previouslyFocused.current?.focus?.();
    };
  }, [isOpen]);

  /**
   * Las 3 opciones más probables (mismos umbrales de siempre). No se listan aparte:
   * cada una se marca en la fila de su mercado para no repetir datos, y la que coincide
   * con el pronóstico ya está destacada en su recuadro.
   */
  const probable = useMemo(() => {
    const mm = match?.multiMarkets;
    if (!match || !mm) return new Set<string>();
    const ext = match.extMarkets;
    const cands: { key: string; prob: number; ok: boolean }[] = [
      { key: '1', prob: mm.win1, ok: mm.win1 >= 60 },
      { key: '2', prob: mm.win2, ok: mm.win2 >= 60 },
      { key: 'over25', prob: mm.over25, ok: mm.over25 >= 55 },
      { key: 'dc1x', prob: mm.dc1x, ok: mm.dc1x >= 80 },
      { key: 'dcx2', prob: mm.dcx2, ok: mm.dcx2 >= 80 },
      ...(ext
        ? [
            { key: 'home05', prob: ext.goals_home_over05, ok: ext.goals_home_over05 >= 85 },
            { key: 'away05', prob: ext.goals_away_over05, ok: ext.goals_away_over05 >= 85 },
          ]
        : []),
    ];
    return new Set(
      cands
        .filter((c) => c.ok)
        .sort((a, b) => b.prob - a.prob)
        .slice(0, 3)
        .map((c) => c.key),
    );
  }, [match]);

  if (!isOpen || !match) return null;

  const mm = match.multiMarkets;
  const ext = match.extMarkets;
  const tr = match.totalsRaw;
  const primary = match.recommendations?.find((item) => item.primary);
  const pick = primary
    ? { label: recommendationText(primary, match.home, match.away), code: primary.market, prob: primary.probability, odd: primary.odd }
    : pickMeta(match);
  const topOutcome = mm ? uniqueTopPick(mm) : null;
  const values = matchValues(match);
  const pickVal = pick && !primary ? values[pick.code as '1' | 'X' | '2'] : undefined;

  const matchDate = match.sortDate ? new Date(match.sortDate) : null;
  const dateStr = matchDate
    ? matchDate.toLocaleDateString('es', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';
  const timeStr = matchDate
    ? matchDate.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })
    : match.time;

  const stageBit = match.stageLabel || match.stage
    ? ` · ${humanStageLabel(match.stage, match.stageLabel)}`
    : match.matchday
      ? ` · Jornada ${match.matchday}`
      : '';

  const hasProjections = !!(match.homePred && match.awayPred);
  const showAnalysis = !!((user && match.id != null) || match.analysis || match.contextSummary);

  // Cada pestaña aparece solo cuando tiene datos propios para mostrar.
  const tabs: { id: TabId; label: string; show: boolean }[] = [
    { id: 'summary', label: 'Resumen', show: true },
    { id: 'options', label: 'Opciones', show: !!mm },
    { id: 'team', label: 'Equipos', show: hasProjections },
  ];
  const visibleTabs = match.locked ? [] : tabs.filter((t) => t.show);
  const activeTab = visibleTabs.some((t) => t.id === tab) ? tab : 'summary';

  const selectTab = (id: TabId) => {
    setTab(id);
    // Cada pestaña empieza arriba: la cabecera y las pestañas no se mueven, solo el cuerpo.
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  };

  const onTabsKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = visibleTabs.findIndex((t) => t.id === activeTab);
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % visibleTabs.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + visibleTabs.length) % visibleTabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = visibleTabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    selectTab(visibleTabs[next].id);
    requestAnimationFrame(() => document.getElementById(`match-tab-${visibleTabs[next].id}`)?.focus());
  };

  const outcomeCells: { key: '1' | 'X' | '2'; label: string; value: number; odd?: number }[] = mm
    ? [
        { key: '1', label: match.home, value: mm.win1, odd: match.oddsRaw?.home },
        { key: 'X', label: 'Empate', value: mm.draw, odd: match.oddsRaw?.draw },
        { key: '2', label: match.away, value: mm.win2, odd: match.oddsRaw?.away },
      ]
    : [];

  const marketGroups: MarketGroup[] = mm
    ? [
        {
          title: 'Resultado final',
          rows: [
            { key: '1', label: `Gana ${match.home}`, prob: mm.win1, odd: match.oddsRaw?.home, probable: probable.has('1') },
            { key: 'X', label: 'Empate', prob: mm.draw, odd: match.oddsRaw?.draw },
            { key: '2', label: `Gana ${match.away}`, prob: mm.win2, odd: match.oddsRaw?.away, probable: probable.has('2') },
          ],
        },
        {
          title: 'Gana o empata',
          rows: [
            { key: 'dc1x', label: `${match.home} o empate`, sub: 'No pierde el local', prob: mm.dc1x, probable: probable.has('dc1x') },
            { key: 'dcx2', label: `${match.away} o empate`, sub: 'No pierde el visitante', prob: mm.dcx2, probable: probable.has('dcx2') },
          ],
        },
        {
          title: 'Goles en el partido',
          rows: [
            { key: 'over25', label: 'Más de 2.5 goles', sub: '3 o más goles en total', prob: mm.over25, odd: tr?.odd_over25, probable: probable.has('over25') },
            ...(mm.under35 != null
              ? [{ key: 'under35', label: 'Menos de 3.5 goles', sub: '3 goles o menos en total', prob: mm.under35, odd: tr?.odd_under35 }]
              : []),
            ...(ext ? [{ key: 'over35', label: 'Más de 3.5 goles', sub: '4 o más goles en total', prob: ext.goals_over35, odd: tr?.odd_over35 }] : []),
          ],
        },
        ...(ext
          ? (
              [
                { team: match.home, xg: ext.xg_home, side: 'home' as const },
                { team: match.away, xg: ext.xg_away, side: 'away' as const },
              ].map(({ team, xg, side }) => {
                const h = side === 'home';
                return {
                  title: `Goles de ${team}`,
                  aside: <span className="badge-soft" title="Goles esperados según la calidad de sus ocasiones">xG {xg}</span>,
                  rows: [
                    { key: `${side}05`, label: 'Marca 1 gol o más', prob: h ? ext.goals_home_over05 : ext.goals_away_over05, odd: h ? ext.odd_gh_over05 : ext.odd_ga_over05, probable: probable.has(`${side}05`) },
                    { key: `${side}15`, label: 'Marca 2 o más', prob: h ? ext.goals_home_over15 : ext.goals_away_over15, odd: h ? ext.odd_gh_over15 : ext.odd_ga_over15 },
                    { key: `${side}25`, label: 'Marca 3 o más', prob: h ? ext.goals_home_over25 : ext.goals_away_over25, odd: h ? ext.odd_gh_over25 : ext.odd_ga_over25 },
                  ],
                };
              })
            )
          : []),
      ]
    : [];

  const dialog = (
    <div className="match-dialog-overlay" onClick={onClose} role="presentation">
      <div
        ref={panelRef}
        className="match-dialog-panel fade-in"
        style={{ animationDuration: '0.2s' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`${match.home} vs ${match.away}`}
      >
        {/* Cabecera fija: competición y fecha → equipos */}
        <header className="panel-band flex-shrink-0 px-4 sm:px-5 pt-3 pb-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex items-center gap-2.5 pt-1.5">
              {match.league ? <LeagueMark league={match.league} size={24} /> : null}
              <p className="text-meta min-w-0" style={{ color: 'var(--text-muted)' }}>
                <span className="block truncate">
                  {match.league}
                  {stageBit}
                </span>
                <span className="block truncate first-letter:uppercase">
                  {dateStr}
                  {timeStr ? ` · ${timeStr}` : ''}
                </span>
              </p>
            </div>
            <button ref={closeBtnRef} type="button" onClick={onClose} className="icon-btn -mr-2" aria-label="Cerrar">
              <X size={20} aria-hidden />
            </button>
          </div>

          <div className="match-dialog-teams grid items-start gap-2 mt-3" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)' }}>
            {[{ name: match.home, logo: match.homeLogo }, null, { name: match.away, logo: match.awayLogo }].map((t, i) =>
              t ? (
                <div key={i} className="flex flex-col items-center gap-1.5 min-w-0 text-center">
                  <TeamCrest src={t.logo || getTeamLogo(t.name)} name={t.name} size={42} rounded="lg" />
                  <span
                    className="font-semibold leading-snug line-clamp-2 max-w-full break-words"
                    style={{ color: 'var(--text)', fontSize: 'var(--text-read-size)' }}
                  >
                    {t.name}
                  </span>
                </div>
              ) : (
                <div key={i} className="flex flex-col items-center gap-1 pt-3">
                  <span className="text-meta font-semibold" style={{ color: 'var(--text-dim)' }}>vs</span>
                  {match.live && (
                    <span
                      className="font-semibold rounded-full px-2 py-0.5"
                      style={{
                        fontSize: 'var(--text-label-size)',
                        color: 'var(--text)',
                        background: 'var(--surface)',
                        border: '1px solid var(--control-border)',
                      }}
                    >
                      En vivo
                    </span>
                  )}
                </div>
              ),
            )}
          </div>
        </header>

        {visibleTabs.length > 1 && (
          <div className="tabs-underline flex-shrink-0" role="tablist" aria-label="Secciones del partido" onKeyDown={onTabsKey}>
            {visibleTabs.map((t) => (
              <button
                key={t.id}
                id={`match-tab-${t.id}`}
                type="button"
                role="tab"
                aria-selected={activeTab === t.id}
                aria-controls="match-tabpanel"
                tabIndex={activeTab === t.id ? 0 : -1}
                onClick={() => selectTab(t.id)}
                className="tabs-underline__tab"
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {/* Cuerpo con scroll interno */}
        <div
          ref={bodyRef}
          id="match-tabpanel"
          className="match-dialog-body flex flex-col gap-5"
          role={visibleTabs.length > 1 ? 'tabpanel' : undefined}
          aria-labelledby={visibleTabs.length > 1 ? `match-tab-${activeTab}` : undefined}
        >
          {match.locked && (
            <div className="text-center px-4 py-6 rounded-[var(--radius-lg)]" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
              <Lock size={22} className="mx-auto mb-2" style={{ color: 'var(--text-muted)' }} aria-hidden />
              <p className="font-semibold" style={{ color: 'var(--text)', fontSize: 'var(--text-read-size)' }}>
                Este pronóstico es para usuarios con cuenta
              </p>
              <p className="text-meta mt-1.5 mx-auto measure" style={{ fontSize: 'var(--text-control-size)' }}>
                Sin cuenta ves los 3 partidos más próximos de cada liga. Con una cuenta gratis ves
                todos, con mercados de goles y el análisis con IA.
              </p>
              <div className="flex flex-col sm:flex-row gap-2 justify-center mt-4">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() =>
                    openAuth({ register: true, reason: 'Crea tu cuenta gratis para ver todos los pronósticos.' })
                  }
                >
                  Crear cuenta gratis
                </button>
                <button type="button" className="btn-secondary" onClick={() => openAuth({ register: false })}>
                  Ya tengo cuenta
                </button>
              </div>
            </div>
          )}

          {!match.locked && activeTab === 'summary' && (
            <>
              {pick && (
                <div
                  className="grid items-center gap-x-4 px-4 py-3.5 sm:px-5 sm:py-4 rounded-[var(--radius-lg)]"
                  style={{ gridTemplateColumns: 'minmax(0, 1fr) auto', background: 'var(--pick-strong)', color: 'var(--pick-fg)' }}
                >
                  <div className="min-w-0">
                    <p className="text-eyebrow" style={{ color: 'var(--pick-fg-muted)' }}>
                      {primary ? `Sugerencia · ${recommendationLabel[primary.category]}` : 'Pronóstico del modelo'}
                    </p>
                    <p className="font-semibold mt-1 leading-snug" style={{ fontSize: 'var(--md-pick-title)' }}>
                      {pick.label}
                    </p>
                    {(pick.odd != null || pickVal) && (
                      <p className="flex flex-wrap items-center gap-2 mt-1.5 text-meta" style={{ color: 'var(--pick-fg-muted)' }}>
                        {pick.odd != null && (
                          <span className="text-mono" title="Cuota decimal de la casa de apuestas">
                            cuota {pick.odd.toFixed(2)}
                          </span>
                        )}
                        {pickVal && <ValueBadge value={pickVal} market={pick.code as ValueOutcome} />}
                        {primary && primary.probability < 40 && <span>Probabilidad de acierto baja</span>}
                        {primary && primary.category !== 'value' && <span>Sin valor estimado frente a la cuota</span>}
                      </p>
                    )}
                  </div>
                  <p className="text-mono font-bold leading-none" style={{ fontSize: 'var(--md-pick-pct)' }}>
                    {pick.prob.toFixed(1)}
                    <span style={{ fontSize: '0.5em' }}>%</span>
                  </p>
                </div>
              )}

              {mm && (
                <section className="flex flex-col gap-3">
                  <SectionTitle
                    aside={
                      <span className="badge-soft">
                        {match.featuresSource === 'model_cold_start' ? 'Equipo con pocos datos' : 'Pronóstico publicado'}
                      </span>
                    }
                  >
                    Resultado final
                  </SectionTitle>
                  <div className="outcome-strip">
                    <div className="outcome-strip__legend">
                      {outcomeCells.map(({ key, label, value, odd }) => {
                        const active = topOutcome === key;
                        return (
                          <div key={key} className={`outcome-strip__item${active ? ' is-top' : ''}`}>
                            <span className="outcome-strip__label">{label}</span>
                            <span className="outcome-strip__nums">
                              <span className="outcome-strip__pct text-mono">{value.toFixed(1)}%</span>
                              {odd != null && (
                                <span className="text-mono text-meta" title="Cuota de la casa de apuestas">
                                  {odd.toFixed(2)}
                                </span>
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <div
                      className="outcome-strip__bar"
                      role="img"
                      aria-label={outcomeCells.map((c) => `${c.label} ${c.value.toFixed(1)} %`).join(', ')}
                    >
                      {outcomeCells.map(({ key, value }) => (
                        <span
                          key={key}
                          className={topOutcome === key ? 'is-top' : undefined}
                          style={{ flexGrow: Math.max(value, 0.5) }}
                        />
                      ))}
                    </div>
                  </div>
                  <Hint>
                    Probabilidad de victoria local, empate o victoria visitante; la cifra pequeña es la cuota.
                    El valor frente a cada cuota está en Opciones.
                  </Hint>
                </section>
              )}

              {showAnalysis && <AiAnalysis matchId={match.id} fallback={match.analysis || match.contextSummary} />}
            </>
          )}

          {!match.locked && activeTab === 'options' && mm && <MarketTable groups={marketGroups} match={match} />}

          {!match.locked && activeTab === 'team' && match.homePred && match.awayPred && (
            <section className="flex flex-col gap-3">
              <SectionTitle>Proyecciones del modelo</SectionTitle>
              <div className="match-dialog-grid">
                <CompareRow label="xG" left={match.homePred.expectedGoals} right={match.awayPred.expectedGoals} format={(v) => v.toFixed(1)} />
                <CompareRow label="Posesión" left={match.homePred.possession} right={match.awayPred.possession} format={(v) => `${v}%`} />
                <CompareRow label="Tiros" left={match.homePred.shots} right={match.awayPred.shots} format={(v) => `${v}`} />
              </div>
            </section>
          )}

        </div>
      </div>
    </div>
  );

  return createPortal(dialog, document.body);
};
