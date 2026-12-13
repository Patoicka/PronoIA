import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { RoundOption } from '../../lib/matchRounds';

interface MatchRoundNavProps {
  rounds: RoundOption[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  /** Clave de la jornada “ancla” (actual/próxima con partidos). */
  anchorKey?: string | null;
}

/** Selector de jornada: ‹ etiqueta › y un salto a la jornada actual cuando no está a la vista. */
export const MatchRoundNav: React.FC<MatchRoundNavProps> = ({
  rounds,
  selectedKey,
  onSelect,
  anchorKey = null,
}) => {
  if (!rounds.length) return null;

  const idx = Math.max(0, rounds.findIndex((r) => r.key === selectedKey));
  const selected = rounds[idx] ?? rounds[0];
  const canPrev = idx > 0;
  const canNext = idx < rounds.length - 1;
  const isAnchor = !!anchorKey && selected.key === anchorKey;
  const anchorExists = !!anchorKey && rounds.some((r) => r.key === anchorKey);

  return (
    <nav aria-label="Jornadas" className="round-nav">
      <button
        type="button"
        className="round-nav__arrow"
        disabled={!canPrev}
        aria-label="Jornada anterior"
        onClick={() => canPrev && onSelect(rounds[idx - 1].key)}
      >
        <ChevronLeft size={18} aria-hidden />
      </button>

      <p className="round-nav__label" aria-live="polite">
        <strong>{selected.label}</strong>
        {selected.dateRange && <span>· {selected.dateRange}</span>}
        {isAnchor && <span>· actual</span>}
      </p>

      <button
        type="button"
        className="round-nav__arrow"
        disabled={!canNext}
        aria-label="Jornada siguiente"
        onClick={() => canNext && onSelect(rounds[idx + 1].key)}
      >
        <ChevronRight size={18} aria-hidden />
      </button>

      {!isAnchor && anchorExists && (
        <button
          type="button"
          className="round-nav__today"
          onClick={() => anchorKey && onSelect(anchorKey)}
        >
          Actual
        </button>
      )}
    </nav>
  );
};
