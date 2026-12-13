import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { Match } from '../../types/match';
import { uniqueTopPick } from '../../lib/matchRounds';
import { bestValue } from '../../lib/value';
import { ValueBadge } from './ValueBadge';

interface RoundSummaryProps {
  /** Partidos de la jornada a la vista (ya filtrados y ordenados). */
  matches: Match[];
  onOpen: (match: Match) => void;
}

const MAX_ITEMS = 3;

function pickText(m: Match, top: '1' | 'X' | '2'): string {
  if (top === 'X') return 'Empate';
  return `Gana ${top === '1' ? m.home : m.away}`;
}

/**
 * Columna lateral de Predicciones (solo pantallas anchas): cómo leer la lista y
 * accesos a los pronósticos más claros y a los partidos con valor de la jornada.
 * Todo se calcula con los datos ya cargados; no hace peticiones.
 */
export const RoundSummary: React.FC<RoundSummaryProps> = ({ matches, onOpen }) => {
  const clearest = useMemo(
    () =>
      matches
        .flatMap((m) => {
          const mm = m.multiMarkets;
          const top = mm ? uniqueTopPick(mm) : null;
          if (!mm || !top) return [];
          const prob = top === '1' ? mm.win1 : top === 'X' ? mm.draw : mm.win2;
          return [{ match: m, top, prob }];
        })
        .sort((a, b) => b.prob - a.prob)
        .slice(0, MAX_ITEMS),
    [matches],
  );

  const withValue = useMemo(
    () =>
      matches
        .flatMap((m) => {
          const v = bestValue(m);
          return v ? [{ match: m, ...v }] : [];
        })
        .sort((a, b) => b.value.ev - a.value.ev)
        .slice(0, MAX_ITEMS),
    [matches],
  );

  return (
    <aside className="round-summary" aria-label="Resumen de la jornada">
      <section className="panel p-5">
        <h2 className="text-title">Cómo leer la lista</h2>
        <dl className="mt-4 flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <dt className="prob-cell is-pick flex-shrink-0" style={{ width: '3.5rem' }}>
              <span aria-hidden>69%</span>
              <span className="sr-only">Celda azul</span>
            </dt>
            <dd className="text-meta" style={{ fontSize: 'var(--text-control-size)' }}>
              El resultado que el modelo considera más probable.
            </dd>
          </div>
          <div className="flex items-start gap-3">
            <dt className="flex-shrink-0 pt-0.5">
              <span
                className="inline-flex rounded-full font-semibold"
                style={{
                  fontSize: 'var(--text-label-size)',
                  padding: '0.125rem 0.5rem',
                  color: 'var(--value)',
                  background: 'var(--value-bg)',
                  border: '1px solid var(--value-border)',
                }}
              >
                Alto valor en 1
              </span>
            </dt>
            <dd className="text-meta" style={{ fontSize: 'var(--text-control-size)' }}>
              La cuota de ese resultado paga más de lo que el modelo considera justo.
            </dd>
          </div>
        </dl>
        <Link to="/metodologia" className="link-action focus-ring rounded-sm inline-block mt-4">
          Cómo funcionan las predicciones
        </Link>
      </section>

      {(clearest.length > 0 || withValue.length > 0) && (
        <section className="panel overflow-hidden">
          <h2 className="text-title px-5 pt-4 pb-3">En esta jornada</h2>

          {clearest.length > 0 && (
            <div className="pb-2">
              <p className="text-eyebrow px-5 pb-1">Pronósticos más claros</p>
              <ul>
                {clearest.map(({ match, top, prob }) => (
                  <li key={`c-${match.id ?? match.home}`}>
                    <button type="button" className="round-summary__item focus-ring" onClick={() => onOpen(match)}>
                      <span className="min-w-0">
                        <span className="block truncate font-medium" style={{ color: 'var(--text)' }}>
                          {match.home} – {match.away}
                        </span>
                        <span className="block truncate text-meta">{pickText(match, top)}</span>
                      </span>
                      <span className="text-mono font-semibold flex-shrink-0" style={{ color: 'var(--pick-text)' }}>
                        {prob.toFixed(0)}%
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {withValue.length > 0 && (
            <div className="pb-2" style={{ borderTop: clearest.length ? '1px solid var(--line)' : undefined }}>
              <p className="text-eyebrow px-5 pt-3 pb-1">Con valor</p>
              <ul>
                {withValue.map(({ match, outcome, value }) => (
                  <li key={`v-${match.id ?? match.home}`}>
                    <button type="button" className="round-summary__item focus-ring" onClick={() => onOpen(match)}>
                      <span className="block min-w-0 truncate font-medium" style={{ color: 'var(--text)' }}>
                        {match.home} – {match.away}
                      </span>
                      <ValueBadge value={value} market={outcome} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </aside>
  );
};
