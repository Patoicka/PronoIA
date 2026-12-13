import React from 'react';
import { VALUE_LABEL, VALUE_MARKET, type PickValue, type ValueOutcome } from '../../lib/value';

const STYLE: Record<PickValue['level'], { color: string; bg: string; border: string }> = {
  high: { color: 'var(--value)', bg: 'var(--value-bg)', border: 'var(--value-border)' },
  medium: { color: 'var(--value)', bg: 'var(--surface)', border: 'var(--value-border-soft)' },
  none: { color: 'var(--text-dim)', bg: 'transparent', border: 'var(--border)' },
};

/**
 * Etiqueta de valor de un pick; el título muestra el valor esperado exacto.
 * `market` añade el mercado visible ("Alto valor en 1"); `marketLabel` lo sustituye por un texto libre.
 */
export const ValueBadge: React.FC<{ value: PickValue; market?: ValueOutcome; marketLabel?: string }> = ({
  value,
  market,
  marketLabel,
}) => {
  const s = STYLE[value.level];
  const pct = `${value.ev >= 0 ? '+' : ''}${(value.ev * 100).toFixed(0)} %`;
  return (
    <span
      className="inline-flex items-center font-semibold whitespace-nowrap rounded-full"
      style={{
        fontSize: 'var(--text-label-size)',
        padding: '0.125rem 0.5rem',
        color: s.color,
        background: s.bg,
        border: `1px solid ${s.border}`,
        lineHeight: 1.35,
      }}
      title={`Valor esperado ${pct} por unidad según el modelo`}
    >
      {VALUE_LABEL[value.level]}
      {marketLabel ? ` en ${marketLabel}` : market ? ` en ${VALUE_MARKET[market]}` : ''}
    </span>
  );
};
