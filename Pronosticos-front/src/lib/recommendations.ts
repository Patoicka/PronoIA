import type { Recommendation } from '../types/match';

export const recommendationCategories: Recommendation['category'][] = [
  'value', 'high_confidence', 'medium_confidence', 'risky',
];

export const recommendationLabel: Record<Recommendation['category'], string> = {
  value: 'Valor estimado',
  high_confidence: 'Confianza alta',
  medium_confidence: 'Confianza media',
  risky: 'Arriesgado',
};

/**
 * Texto de la sugerencia con el nombre del equipo: el back guarda «Local», «Visita»…
 * y en pantalla debe leerse igual que el pronóstico del modelo («Gana Liverpool FC»).
 */
export function recommendationText(
  rec: Pick<Recommendation, 'market' | 'label'>,
  home: string,
  away: string,
): string {
  switch (rec.market) {
    case 'home': return `Gana ${home}`;
    case 'away': return `Gana ${away}`;
    case 'draw': return 'Empate';
    case 'dc_1x': return `${home} o empate`;
    case 'dc_x2': return `${away} o empate`;
    default: return rec.label;
  }
}
