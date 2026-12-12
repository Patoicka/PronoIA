import { apiJson } from './api';

/** Acierto 1X2 del modelo en partidos históricos que no usó para entrenar. */
export interface ModelBacktest {
  market: '1x2';
  matches: number;
  /** Porcentaje 0–100, ya redondeado a un decimal. */
  accuracy: number;
  /** Acierto de elegir siempre el resultado más frecuente (el local). */
  baselineAccuracy: number | null;
  from: string | null;
  to: string | null;
  modelVersion: string;
}

export function getModelBacktest(signal?: AbortSignal): Promise<ModelBacktest> {
  return apiJson<ModelBacktest>('/api/model/backtest', { signal });
}
