import type { Match } from '../types/match';

/**
 * Valor de un pick: compara la probabilidad del modelo con la cuota de la casa.
 * Valor esperado = probabilidad × cuota − 1. Si es positivo, la cuota paga más
 * de lo que el modelo considera justo.
 *
 * Umbrales fijados con las cuotas de Premier League (dic. 2026): con ellos
 * ~1 de cada 15 resultados sale con alto valor. El modelo aún no tiene
 * calibración prospectiva, así que es una señal, no una garantía.
 */
export const HIGH_VALUE_EV = 0.1;
export const MEDIUM_VALUE_EV = 0.03;

export type ValueLevel = 'high' | 'medium' | 'none';

export interface PickValue {
  level: ValueLevel;
  /** Valor esperado por unidad apostada (0.12 = +12 %). */
  ev: number;
}

export const VALUE_LABEL: Record<ValueLevel, string> = {
  high: 'Alto valor',
  medium: 'Valor medio',
  none: 'Sin valor',
};

/** null si no hay cuota: sin cuota no se puede decir nada del valor. */
export function pickValue(probPct: number | undefined, odd: number | undefined): PickValue | null {
  if (probPct == null || odd == null || !Number.isFinite(odd) || odd <= 1) return null;
  const ev = (probPct / 100) * odd - 1;
  const level: ValueLevel = ev >= HIGH_VALUE_EV ? 'high' : ev >= MEDIUM_VALUE_EV ? 'medium' : 'none';
  return { level, ev };
}

export type ValueOutcome = '1' | 'X' | '2' | 'over25';

/** Texto del mercado al que se refiere el valor: nunca es una cualidad del equipo. */
export const VALUE_MARKET: Record<ValueOutcome, string> = {
  '1': '1',
  X: 'X',
  '2': '2',
  over25: '+2.5 goles',
};

/** Valor de cada resultado con cuota disponible. */
export function matchValues(match: Match): Partial<Record<ValueOutcome, PickValue>> {
  const mm = match.multiMarkets;
  if (!mm) return {};
  const out: Partial<Record<ValueOutcome, PickValue>> = {};
  const add = (key: ValueOutcome, v: PickValue | null) => {
    if (v) out[key] = v;
  };
  add('1', pickValue(mm.win1, match.oddsRaw?.home));
  add('X', pickValue(mm.draw, match.oddsRaw?.draw));
  add('2', pickValue(mm.win2, match.oddsRaw?.away));
  add('over25', pickValue(mm.over25, match.totalsRaw?.odd_over25));
  return out;
}

/** El resultado con más valor del partido, solo si llega a valor medio. */
export function bestValue(match: Match): { outcome: ValueOutcome; value: PickValue } | null {
  let best: { outcome: ValueOutcome; value: PickValue } | null = null;
  for (const [outcome, value] of Object.entries(matchValues(match)) as [ValueOutcome, PickValue][]) {
    if (value.level === 'none') continue;
    if (!best || value.ev > best.value.ev) best = { outcome, value };
  }
  return best;
}
