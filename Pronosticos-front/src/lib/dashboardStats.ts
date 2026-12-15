import { buildDashboardStats, type DashboardStats, type DashboardStatsPeriod } from '../types/dashboardStats';
import { apiJson } from './api';

export type { DashboardStats, DashboardStatsPeriod };

export async function getDashboardStats(period: DashboardStatsPeriod, signal?: AbortSignal): Promise<DashboardStats> {
  const counts = await apiJson<{
    totalPredictions: number;
    evaluatedPredictions: number;
    correctPredictions: number;
  }>(`/api/predictions/stats?period=${period}`, { signal });
  return buildDashboardStats(counts);
}

export function formatAccuracy(pct: number): string {
  if (!Number.isFinite(pct) || pct <= 0) return '—';
  const rounded = Math.round(pct * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}
