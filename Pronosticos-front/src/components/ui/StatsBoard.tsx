import React from 'react';
import { formatAccuracy, type DashboardStats } from '../../lib/dashboardStats';

/**
 * Kronos en números: un solo panel con el porcentaje de acierto como anillo
 * (verde = acertadas, rojo = fallidas) y las cifras del periodo al lado.
 */
export const StatsBoard: React.FC<{ stats: DashboardStats | null }> = ({ stats }) => {
  const evaluated = stats?.evaluatedPredictions ?? 0;
  const correct = stats?.correctPredictions ?? 0;
  const pending = stats?.pendingPredictions ?? 0;
  const share = evaluated > 0 ? correct / evaluated : 0;
  const R = 42;
  const C = 2 * Math.PI * R;
  const accuracy = stats && evaluated > 0 ? formatAccuracy(stats.accuracyPercentage) : '—';

  const figures = [
    { key: 'total', label: 'Sugerencias', value: stats?.totalPredictions, dot: 'var(--pick)', note: stats ? `${pending} pendientes` : undefined },
    { key: 'ok', label: 'Acertadas', value: stats?.correctPredictions, dot: 'var(--value)' },
    { key: 'ko', label: 'Fallidas', value: stats?.incorrectPredictions, dot: 'var(--danger)' },
  ];

  return (
    <div className="panel stats-board">
      <div className="stats-board__ring">
        <svg viewBox="0 0 100 100" role="img" aria-label={evaluated > 0 ? `Acierto ${accuracy}: ${correct} de ${evaluated} partidos terminados` : 'Aún no hay partidos terminados'}>
          <circle cx="50" cy="50" r={R} className="stats-board__track" />
          {evaluated > 0 && (
            <>
              <circle cx="50" cy="50" r={R} className="stats-board__arc stats-board__arc--ko" />
              <circle
                cx="50"
                cy="50"
                r={R}
                className="stats-board__arc stats-board__arc--ok"
                strokeDasharray={`${share * C} ${C}`}
              />
            </>
          )}
        </svg>
        <span className="stats-board__center">
          <span className="stats-board__pct text-mono">{accuracy}</span>
          <span className="stats-board__caption">de acierto</span>
        </span>
      </div>

      <div className="stats-board__body">
        <dl className="stats-board__figures">
          {figures.map((f) => (
            <div key={f.key} className="stats-board__figure">
              <dt>
                <span className="stats-board__dot" style={{ background: f.dot }} aria-hidden />
                {f.label}
              </dt>
              <dd className="text-mono">{f.value ?? '—'}</dd>
              {f.note && <dd className="stats-board__note">{f.note}</dd>}
            </div>
          ))}
        </dl>
        <p className="stats-board__foot">
          {!stats
            ? 'Sin datos del periodo.'
            : evaluated > 0
              ? `Sobre ${evaluated} ${evaluated === 1 ? 'partido terminado' : 'partidos terminados'}. Solo cuenta la sugerencia principal de cada partido.`
              : 'Aún no hay partidos terminados en este periodo.'}
        </p>
      </div>
    </div>
  );
};
