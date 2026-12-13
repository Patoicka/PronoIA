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
import { matchValues, pickValue } from '../../lib/value';

interface MatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  match: Match | null;
}

type TabId = 'summary' | 'goals' | 'team';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Explicación breve bajo un encabezado de mercado: sin jerga de apuestas. */
const Hint: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-meta measure" style={{ color: 'var(--text-dim)', lineHeight: 1.5 }}>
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

const Divider = () => <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: 0 }} />;

const ProbBar: React.FC<{
  label: string;
  value: number;
  /** Resalta la barra como el lado más probable. */
  strong?: boolean;
  odd?: number;
}> = ({ label, value, strong = false, odd }) => (
  <div>
    <div className="flex justify-between items-baseline gap-3 mb-1.5">
      <span style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)' }}>{label}</span>
      <span className="flex items-baseline gap-2 flex-shrink-0">
        {odd != null && (
          <span className="text-mono text-meta" title="Cuota de la casa de apuestas">
            cuota {odd.toFixed(2)}
          </span>
        )}
        <span
          className="text-mono font-semibold"
          style={{ color: strong ? 'var(--pick-text)' : 'var(--text)', fontSize: 'var(--text-control-size)' }}
        >
          {value.toFixed(1)}%
        </span>
      </span>
    </div>
    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--track)' }}>
      <div
        className="h-full rounded-full bar-fill"
        style={{ width: `${Math.min(value, 100)}%`, background: strong ? 'var(--pick)' : 'var(--text-dim)' }}
      />
    </div>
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
  props.isOpen && props.match ? <OpenMatchModal {...props} /> : null;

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

  const suggested = useMemo(() => {
    if (!match?.multiMarkets) return [];
    const mm = match.multiMarkets;
    const ext = match.extMarkets;
    const tr = match.totalsRaw;
    const bets: { label: string; desc: string; prob: number; odd?: number }[] = [];
    const addIf = (cond: boolean, b: (typeof bets)[0]) => {
      if (cond) bets.push(b);
    };

    addIf(mm.win1 >= 60, {
      label: `Gana ${match.home}`,
      desc: '1',
      prob: mm.win1,
      odd: match.oddsRaw?.home,
    });
    addIf(mm.win2 >= 60, {
      label: `Gana ${match.away}`,
      desc: '2',
      prob: mm.win2,
      odd: match.oddsRaw?.away,
    });
    addIf(mm.over25 >= 55, {
      label: 'Más de 2.5 goles',
      desc: 'Over 2.5',
      prob: mm.over25,
      odd: tr?.odd_over25,
    });
    addIf(mm.dc1x >= 80, { label: `${match.home} o Empate`, desc: 'DC 1X', prob: mm.dc1x });
    addIf(mm.dcx2 >= 80, { label: `${match.away} o Empate`, desc: 'DC X2', prob: mm.dcx2 });
    if (ext) {
      addIf(ext.goals_home_over05 >= 85, {
        label: `${match.home} marca`,
        desc: '+0.5',
        prob: ext.goals_home_over05,
        odd: ext.odd_gh_over05,
      });
      addIf(ext.goals_away_over05 >= 85, {
        label: `${match.away} marca`,
        desc: '+0.5',
        prob: ext.goals_away_over05,
        odd: ext.odd_ga_over05,
      });
    }
    return bets.sort((a, b) => b.prob - a.prob).slice(0, 3);
  }, [match]);

  if (!isOpen || !match) return null;

  const mm = match.multiMarkets;
  const ext = match.extMarkets;
  const tr = match.totalsRaw;
  const pick = pickMeta(match);
  const topOutcome = mm ? uniqueTopPick(mm) : null;
  const values = matchValues(match);
  const pickVal = pick ? values[pick.code as '1' | 'X' | '2'] : undefined;
  const hasValues = Object.keys(values).length > 0;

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

  const tabs: { id: TabId; label: string; show: boolean }[] = [
    { id: 'summary', label: 'Resumen', show: true },
    { id: 'goals', label: 'Goles', show: !!mm },
    { id: 'team', label: 'Equipos', show: !!(ext || (match.homePred && match.awayPred)) },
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

  const showAnalysis = !!((user && match.id != null) || match.analysis || match.contextSummary);

  const outcomeCells: { key: '1' | 'X' | '2'; label: string; value: number; odd?: number }[] = mm
    ? [
        { key: '1', label: match.home, value: mm.win1, odd: match.oddsRaw?.home },
        { key: 'X', label: 'Empate', value: mm.draw, odd: match.oddsRaw?.draw },
        { key: '2', label: match.away, value: mm.win2, odd: match.oddsRaw?.away },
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

          <div className="grid items-start gap-2 mt-3" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)' }}>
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
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3.5 rounded-[var(--radius-lg)]"
                  style={{ background: 'var(--pick-strong)', color: 'var(--pick-fg)' }}
                >
                  <div className="min-w-0">
                    <p className="text-eyebrow" style={{ color: 'var(--pick-fg-muted)' }}>
                      Pronóstico del modelo
                    </p>
                    <p className="font-semibold mt-1 leading-snug" style={{ fontSize: '1.125rem' }}>
                      {pick.label}
                    </p>
                    {(pick.odd != null || pickVal) && (
                      <p className="flex flex-wrap items-center gap-2 mt-1.5 text-meta" style={{ color: 'var(--pick-fg-muted)' }}>
                        {pick.odd != null && (
                          <span className="text-mono" title="Cuota decimal de la casa de apuestas">
                            cuota {pick.odd.toFixed(2)}
                          </span>
                        )}
                        {pickVal && <ValueBadge value={pickVal} />}
                      </p>
                    )}
                  </div>
                  <p className="text-mono font-bold leading-none" style={{ fontSize: '2.375rem' }}>
                    {pick.prob.toFixed(1)}
                    <span style={{ fontSize: '1.125rem' }}>%</span>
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
                  <div className="grid grid-cols-3 gap-2">
                    {outcomeCells.map(({ key, label, value, odd }) => {
                      const active = topOutcome === key;
                      const outcomeValue = values[key];
                      return (
                        <div
                          key={key}
                          className="flex flex-col justify-between gap-1.5 px-2.5 py-2.5 rounded-[var(--radius-md)] min-w-0"
                          style={{
                            background: active ? 'var(--pick-soft)' : 'var(--surface)',
                            border: `1px solid ${active ? 'var(--pick)' : 'var(--border)'}`,
                          }}
                        >
                          <span
                            className="font-semibold line-clamp-2 break-words leading-snug"
                            style={{ fontSize: 'var(--text-meta-size)', color: active ? 'var(--pick-text)' : 'var(--text-muted)' }}
                          >
                            {label}
                          </span>
                          <span className="flex items-baseline justify-between gap-1">
                            <span className="text-mono font-bold" style={{ fontSize: '1.125rem', color: 'var(--text)' }}>
                              {value.toFixed(1)}%
                            </span>
                            {odd != null && (
                              <span className="text-mono text-meta" title="Cuota de la casa de apuestas">
                                {odd.toFixed(2)}
                              </span>
                            )}
                          </span>
                          <span className="h-1 rounded-full overflow-hidden" style={{ background: 'var(--track)' }}>
                            <span
                              className="block h-full rounded-full"
                              style={{ width: `${Math.min(value, 100)}%`, background: active ? 'var(--pick)' : 'var(--text-dim)' }}
                            />
                          </span>
                          {outcomeValue && outcomeValue.level !== 'none' && (
                            <span className="mt-0.5">
                              <ValueBadge value={outcomeValue} />
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <Hint>
                    Probabilidad de que gane el local, haya empate o gane el visitante.
                    {hasValues &&
                      ' El valor compara nuestra probabilidad con la cuota: hay valor cuando la cuota paga más de lo que el modelo considera justo. Es una estimación, no una garantía.'}
                  </Hint>
                </section>
              )}

              {mm && (
                <>
                  <Divider />
                  <section className="flex flex-col gap-3">
                    <SectionTitle>Gana o empata</SectionTitle>
                    <ProbBar label={`${match.home} o empate`} value={mm.dc1x} strong={mm.dc1x >= mm.dcx2} />
                    <ProbBar label={`${match.away} o empate`} value={mm.dcx2} strong={mm.dcx2 > mm.dc1x} />
                    <Hint>
                      El equipo no pierde: gana o empata. Las dos opciones incluyen el empate, por eso
                      juntas suman más de 100 %.
                    </Hint>
                  </section>
                </>
              )}

              {suggested.length > 0 && (
                <>
                  <Divider />
                  <section className="flex flex-col gap-2">
                    <SectionTitle>Lo más probable según el modelo</SectionTitle>
                    <ul className="flex flex-col">
                      {suggested.map((bet, i) => {
                        const betValue = pickValue(bet.prob, bet.odd);
                        return (
                          <li
                            key={i}
                            className="flex items-center justify-between gap-3 py-2"
                            style={{ borderTop: i ? '1px solid var(--line)' : undefined }}
                          >
                            <span className="min-w-0">
                              <span className="block truncate font-medium" style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)' }}>
                                {bet.label}
                              </span>
                              <span className="text-meta text-mono">
                                {bet.prob.toFixed(1)}%
                                {bet.odd != null ? ` · cuota ${bet.odd.toFixed(2)}` : ''}
                              </span>
                            </span>
                            {betValue && betValue.level !== 'none' && <ValueBadge value={betValue} />}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                </>
              )}

              {showAnalysis && (
                <>
                  <Divider />
                  <AiAnalysis matchId={match.id} fallback={match.analysis || match.contextSummary} />
                </>
              )}

              {match.oddsRaw && (
                <p className="text-meta" style={{ color: 'var(--text-dim)' }}>
                  Cuotas de {match.oddsRaw.bookmaker}.
                </p>
              )}
            </>
          )}

          {!match.locked && activeTab === 'goals' && mm && (
            <>
              <section className="flex flex-col gap-3">
                <SectionTitle aside={tr ? <span className="badge-soft">Con cuotas reales</span> : undefined}>
                  Goles en el partido
                </SectionTitle>
                <ProbBar label="Más de 2.5 goles" value={mm.over25} odd={tr?.odd_over25} strong={mm.over25 >= 50} />
                {ext && (
                  <ProbBar label="Más de 3.5 goles" value={ext.goals_over35} odd={tr?.odd_over35} strong={ext.goals_over35 >= 50} />
                )}
                <Hint>«Más de 2.5 goles» significa 3 o más goles entre los dos equipos.</Hint>
              </section>

              {ext && (
                <>
                  <Divider />
                  <section className="flex flex-col gap-3">
                    <SectionTitle>Goles por equipo</SectionTitle>
                    <div className="overflow-hidden rounded-[var(--radius-md)]" style={{ border: '1px solid var(--border)' }}>
                      <div className="grid grid-cols-[1fr_52px_1fr] px-3 py-2.5 gap-2" style={{ background: 'var(--surface-band)' }}>
                        <div className="min-w-0">
                          <p className="font-semibold truncate" style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)' }}>
                            {match.home}
                          </p>
                          <p className="text-meta">
                            xG <span className="text-mono font-semibold" style={{ color: 'var(--text)' }}>{ext.xg_home}</span>
                          </p>
                        </div>
                        <div />
                        <div className="text-right min-w-0">
                          <p className="font-semibold truncate" style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)' }}>
                            {match.away}
                          </p>
                          <p className="text-meta">
                            xG <span className="text-mono font-semibold" style={{ color: 'var(--text)' }}>{ext.xg_away}</span>
                          </p>
                        </div>
                      </div>

                      {(
                        [
                          { label: '+0.5', hp: ext.goals_home_over05, ho: ext.odd_gh_over05, ap: ext.goals_away_over05, ao: ext.odd_ga_over05 },
                          { label: '+1.5', hp: ext.goals_home_over15, ho: ext.odd_gh_over15, ap: ext.goals_away_over15, ao: ext.odd_ga_over15 },
                          { label: '+2.5', hp: ext.goals_home_over25, ho: ext.odd_gh_over25, ap: ext.goals_away_over25, ao: ext.odd_ga_over25 },
                        ] as const
                      ).map((row) => (
                        <div key={row.label} className="px-3 py-2.5" style={{ borderTop: '1px solid var(--line)' }}>
                          <div className="grid grid-cols-[1fr_52px_1fr] gap-2 items-center mb-1.5">
                            <div className="text-right">
                              <span className="font-semibold text-mono" style={{ color: 'var(--text)' }}>{row.hp.toFixed(1)}%</span>
                              {row.ho != null && (
                                <span className="text-meta text-mono ml-1.5" title="Cuota de la casa de apuestas">{row.ho.toFixed(2)}</span>
                              )}
                            </div>
                            <div className="flex justify-center">
                              <span className="badge-soft">{row.label}</span>
                            </div>
                            <div>
                              <span className="font-semibold text-mono" style={{ color: 'var(--text)' }}>{row.ap.toFixed(1)}%</span>
                              {row.ao != null && (
                                <span className="text-meta text-mono ml-1.5" title="Cuota de la casa de apuestas">{row.ao.toFixed(2)}</span>
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-[1fr_52px_1fr] gap-2">
                            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--track)', transform: 'scaleX(-1)' }}>
                              <div className="h-full rounded-full" style={{ width: `${Math.min(row.hp, 100)}%`, background: row.hp >= row.ap ? 'var(--pick)' : 'var(--text-dim)' }} />
                            </div>
                            <div />
                            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--track)' }}>
                              <div className="h-full rounded-full" style={{ width: `${Math.min(row.ap, 100)}%`, background: row.ap > row.hp ? 'var(--pick)' : 'var(--text-dim)' }} />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <Hint>
                      +0.5 = marca al menos 1 gol; +1.5 = al menos 2; +2.5 = al menos 3. xG son los
                      goles esperados según la calidad de sus ocasiones.
                    </Hint>
                  </section>
                </>
              )}
            </>
          )}

          {!match.locked && activeTab === 'team' && (
            <>
              {match.homePred && match.awayPred && (
                <section className="flex flex-col gap-3">
                  <SectionTitle>Proyecciones del modelo</SectionTitle>
                  <CompareRow label="xG" left={match.homePred.expectedGoals} right={match.awayPred.expectedGoals} format={(v) => v.toFixed(1)} />
                  <CompareRow label="Posesión" left={match.homePred.possession} right={match.awayPred.possession} format={(v) => `${v}%`} />
                  <CompareRow label="Tiros" left={match.homePred.shots} right={match.awayPred.shots} format={(v) => `${v}`} />
                </section>
              )}
              {!match.homePred && !ext && (
                <div className="empty-state">
                  <p className="text-meta">No hay proyecciones de equipo para este partido.</p>
                </div>
              )}
              {ext && !match.homePred && (
                <section className="flex flex-col gap-3">
                  <SectionTitle>Goles esperados (xG)</SectionTitle>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { name: match.home, xg: ext.xg_home, lead: ext.xg_home >= ext.xg_away },
                      { name: match.away, xg: ext.xg_away, lead: ext.xg_away > ext.xg_home },
                    ].map((t) => (
                      <div
                        key={t.name}
                        className="px-3 py-3 text-center rounded-[var(--radius-md)] min-w-0"
                        style={{
                          background: t.lead ? 'var(--pick-soft)' : 'var(--surface-2)',
                          border: `1px solid ${t.lead ? 'var(--pick)' : 'var(--line)'}`,
                        }}
                      >
                        <p className="text-meta mb-1 truncate">{t.name}</p>
                        <p className="font-bold text-mono" style={{ fontSize: '1.25rem', color: 'var(--text)' }}>
                          {t.xg}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(dialog, document.body);
};
