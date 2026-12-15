import React from 'react';
import { Lock } from 'lucide-react';
import type { Match } from '../../types/match';
import { uniqueTopPick } from '../../lib/matchRounds';
import { TeamCrest } from './TeamCrest';
import { recommendationLabel, recommendationText } from '../../lib/recommendations';

interface MatchCardProps {
  match: Match;
  onClick?: () => void;
  index?: number;
  /** Lista única de la jornada (orden por confianza o valor): muestra también el día. */
  showDate?: boolean;
}

type Outcome = '1' | 'X' | '2';

const OUTCOMES: { key: Outcome; label: string }[] = [
  { key: '1', label: 'Local' },
  { key: 'X', label: 'Empate' },
  { key: '2', label: 'Visita' },
];

function formatTime(iso?: string, fallback?: string): string {
  if (iso) {
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
    }
  }
  return fallback || '—';
}

function formatDay(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
}

const pct = (v: number) => `${v.toFixed(0)}%`;

/** Nombre de equipo con escudo; hasta dos líneas antes de recortar. */
const TeamLine: React.FC<{ name: string; logo?: string; badge?: React.ReactNode }> = ({
  name,
  logo,
  badge,
}) => (
  <div className="flex items-center gap-2.5 min-w-0">
    <TeamCrest src={logo} name={name} size={26} rounded="lg" />
    <span
      className="font-medium min-w-0 line-clamp-2 break-words"
      style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)', lineHeight: 1.35 }}
    >
      {name}
    </span>
    {badge && <span className="value-inline flex-shrink-0">{badge}</span>}
  </div>
);

/**
 * Fila de partido dentro de la tarjeta del día.
 * Escritorio: hora · equipos apilados · 1 · X · 2 (· +2.5 goles en pantallas anchas).
 * Móvil: hora + equipos arriba y, debajo, la sugerencia (el 1·X·2 completo está en el modal).
 */
export const MatchCard: React.FC<MatchCardProps> = ({ match, onClick, index = 0, showDate = false }) => {
  const mm = match.multiMarkets;
  const top = mm ? uniqueTopPick(mm) : null;
  const recommendation = match.recommendations?.find((item) => item.primary);
  const time = formatTime(match.sortDate, match.time);
  const day = showDate ? formatDay(match.sortDate) : '';
  const probs: Record<Outcome, number> | null = mm ? { '1': mm.win1, X: mm.draw, '2': mm.win2 } : null;

  const badge = recommendation ? (
    <span className="text-meta" style={{ color: 'var(--text-muted)' }}>
      {recommendationLabel[recommendation.category]}: {recommendationText(recommendation, match.home, match.away)} · cuota{' '}
      {recommendation.odd.toFixed(2)}
    </span>
  ) : null;

  /**
   * Móvil: en lugar de 1·X·2 (que ya están en el modal) se muestra la sugerencia;
   * sin sugerencia con cuota, el resultado más probable según el modelo.
   */
  const outcomeText: Record<Outcome, string> = { '1': `Gana ${match.home}`, X: 'Empate', '2': `Gana ${match.away}` };
  const mobilePick = recommendation
    ? {
        eyebrow: `Sugerencia · ${recommendationLabel[recommendation.category]}`,
        text: recommendationText(recommendation, match.home, match.away),
        prob: recommendation.probability,
        odd: recommendation.odd as number | undefined,
      }
    : probs && top
      ? { eyebrow: 'Pronóstico del modelo', text: outcomeText[top], prob: probs[top], odd: undefined }
      : null;

  const timeEl = match.live ? (
    <span className="font-semibold" style={{ color: 'var(--text)', fontSize: 'var(--text-meta-size)' }}>
      En curso
    </span>
  ) : (
    <span className="flex flex-col">
      {day && (
        <span className="font-medium leading-tight first-letter:uppercase" style={{ color: 'var(--text)', fontSize: 'var(--text-label-size)' }}>
          {day}
        </span>
      )}
      <span className="text-mono" style={{ color: 'var(--text-muted)', fontSize: 'var(--text-control-size)' }}>
        {time}
      </span>
    </span>
  );

  const teams = (withBadge: boolean) => (
    <div className="min-w-0 flex flex-col gap-1.5">
      <TeamLine name={match.home} logo={match.homeLogo} />
      <TeamLine name={match.away} logo={match.awayLogo} />
      {withBadge && badge}
    </div>
  );

  const cells = () =>
    probs ? (
      OUTCOMES.map((o) => (
        <span
          key={o.key}
          className={`prob-cell${top === o.key ? ' is-pick' : ''}`}
          aria-label={`${o.label}: ${pct(probs[o.key])}${top === o.key ? ', pronóstico del modelo' : ''}`}
        >
          <span aria-hidden>{pct(probs[o.key])}</span>
        </span>
      ))
    ) : match.locked ? (
      <>
        <span className="sr-only">Pronóstico disponible con cuenta gratis</span>
        {OUTCOMES.map((o) => (
          <span key={o.key} className="prob-cell is-locked" aria-hidden title="Pronóstico disponible con cuenta gratis">
            <Lock size={14} />
          </span>
        ))}
      </>
    ) : (
      <span
        className="text-meta flex items-center justify-center"
        style={{ gridColumn: 'span 3', color: 'var(--text-dim)' }}
      >
        Sin predicción
      </span>
    );

  return (
    <div
      role="button"
      tabIndex={0}
      className="match-list-row fade-in cursor-pointer px-4 sm:px-5 py-3"
      style={{ animationDelay: `${0.03 * index}s` }}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      aria-label={`${match.home} contra ${match.away}, ${match.live ? 'en curso' : `${day ? `${day}, ` : ''}${time}`}. Ver detalle`}
    >
      {/* —— Escritorio / tablet —— */}
      <div className="match-row-grid hidden sm:grid w-full items-center">
        {timeEl}
        {teams(true)}
        {cells()}
        <span className="over-col prob-cell" aria-label={mm ? `Más de 2.5 goles: ${pct(mm.over25)}` : undefined}>
          {mm ? <span aria-hidden>{pct(mm.over25)}</span> : match.locked ? <Lock size={14} aria-hidden /> : '—'}
        </span>
      </div>

      {/* —— Móvil —— */}
      <div className="flex sm:hidden flex-col gap-3 w-full">
        <div className="grid items-start gap-3" style={{ gridTemplateColumns: '3.25rem minmax(0, 1fr)' }}>
          <div className="pt-1">{timeEl}</div>
          {teams(false)}
        </div>
        {mobilePick ? (
          <div className="match-pick-strip">
            <span className="min-w-0">
              <span className="match-pick-strip__eyebrow">{mobilePick.eyebrow}</span>
              <span className="match-pick-strip__text">
                {mobilePick.text}
                {mobilePick.odd != null && <span className="text-mono match-pick-strip__odd"> · cuota {mobilePick.odd.toFixed(2)}</span>}
              </span>
            </span>
            <span className="match-pick-strip__pct text-mono">{pct(mobilePick.prob)}</span>
          </div>
        ) : match.locked ? (
          <p className="match-pick-strip is-muted">
            <Lock size={14} aria-hidden /> Pronóstico disponible con cuenta gratis
          </p>
        ) : (
          <p className="match-pick-strip is-muted">Sin predicción</p>
        )}
      </div>
    </div>
  );
};
