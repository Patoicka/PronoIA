import React from 'react';
import { VALUE_LABEL, type PickValue } from '../../lib/value';

const STYLE: Record<PickValue['level'], { color: string; bg: string; border: string }> = {
  high: { color: 'var(--success)', bg: 'var(--success-bg)', border: 'rgba(16, 185, 129, 0.35)' },
  medium: { color: 'var(--accent)', bg: 'var(--accent-bg)', border: 'var(--accent-border)' },
  none: { color: 'var(--text-dim)', bg: 'transparent', border: 'var(--border)' },
};

/** Etiqueta de valor de un pick; el título muestra el valor esperado exacto. */
export const ValueBadge: React.FC<{ value: PickValue; suffix?: string }> = ({ value, suffix }) => {
  const s = STYLE[value.level];
  const pct = `${value.ev >= 0 ? '+' : ''}${(value.ev * 100).toFixed(0)} %`;
  return (
    <span
      className="inline-flex items-center gap-1 font-semibold whitespace-nowrap px-1.5 py-0.5 rounded-full"
      style={{
        fontSize: '0.75rem',
        color: s.color,
        background: s.bg,
        border: `1px solid ${s.border}`,
        lineHeight: 1.2,
      }}
      title={`Valor esperado ${pct} por unidad según el modelo`}
    >
      {VALUE_LABEL[value.level]}
      {suffix ? ` · ${suffix}` : ''}
    </span>
  );
};
