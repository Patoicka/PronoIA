import React from 'react';
import type { Match, Recommendation } from '../../types/match';
import { pickValue } from '../../lib/value';
import { recommendationLabel } from '../../lib/recommendations';
import { ValueBadge } from './ValueBadge';

export interface MarketRow {
  key: string;
  label: string;
  /** Aclaración corta bajo el nombre (p. ej. «3 o más goles»). */
  sub?: string;
  prob: number;
  odd?: number | null;
  probable?: boolean;
}

export interface MarketGroup {
  title: string;
  aside?: React.ReactNode;
  rows: MarketRow[];
}

const Chip: React.FC<{ tone?: 'pick' | 'value' | 'neutral'; title?: string; children: React.ReactNode }> = ({
  tone = 'neutral',
  title,
  children,
}) => (
  <span className={`market-chip market-chip--${tone}`} title={title}>
    {children}
  </span>
);

const RecChip: React.FC<{ rec: Recommendation }> = ({ rec }) =>
  rec.category === 'value' ? (
    <Chip tone="value" title="La cuota paga más de lo que el modelo considera justo">
      Valor estimado +{(rec.ev * 100).toFixed(1)} %
    </Chip>
  ) : (
    <Chip>{recommendationLabel[rec.category]}</Chip>
  );

const Row: React.FC<{ row: MarketRow; rec?: Recommendation; top: boolean }> = ({ row, rec, top }) => {
  const odd = row.odd ?? rec?.odd ?? undefined;
  const implied = odd ? Math.min(100 / odd, 100) : null;
  const v = !rec ? pickValue(row.prob, odd) : null;
  const tags = [
    rec?.primary && <Chip key="primary" tone="pick">Sugerencia principal</Chip>,
    rec && <RecChip key="rec" rec={rec} />,
    v && v.level !== 'none' && <ValueBadge key="value" value={v} />,
    row.probable && !rec?.primary && <Chip key="probable" title="Entre las 3 opciones más probables según el modelo">Lo más probable</Chip>,
  ].filter(Boolean);

  return (
    <div className="market-row">
      <div className="market-row__label">
        <span className="market-row__name">{row.label}</span>
        {row.sub && <span className="market-row__sub">{row.sub}</span>}
        {tags.length > 0 && <span className="market-row__tags">{tags}</span>}
      </div>
      <div
        className="market-row__bar"
        role="img"
        aria-label={
          implied != null
            ? `Modelo ${row.prob.toFixed(1)} %, la cuota exige ${implied.toFixed(1)} %`
            : `Modelo ${row.prob.toFixed(1)} %`
        }
      >
        <span className={`market-row__fill${top ? ' is-top' : ''}`} style={{ width: `${Math.min(row.prob, 100)}%` }} />
        {implied != null && <span className="market-row__mark" style={{ left: `${implied}%` }} title={`La cuota exige ${implied.toFixed(1)} %`} />}
      </div>
      <span className={`market-row__pct text-mono${top ? ' is-top' : ''}`}>{row.prob.toFixed(1)}%</span>
      <span className="market-row__odd text-mono">{odd ? odd.toFixed(2) : '—'}</span>
    </div>
  );
};

/** recomendación → clave de fila de la tabla */
const REC_KEY: Record<Recommendation['market'], string> = {
  home: '1',
  draw: 'X',
  away: '2',
  over25: 'over25',
  under35: 'under35',
  dc_1x: 'dc1x',
  dc_x2: 'dcx2',
};

/**
 * Todas las opciones del partido en una tabla: probabilidad del modelo como barra,
 * la marca vertical es la probabilidad que exige la cuota. Si la barra pasa la marca,
 * la cuota paga más de lo que el modelo considera justo.
 */
export const MarketTable: React.FC<{ groups: MarketGroup[]; match: Match }> = ({ groups, match }) => {
  const recs = new Map((match.recommendations ?? []).map((r) => [REC_KEY[r.market], r]));
  const bookmaker = match.oddsRaw?.bookmaker || match.recommendations?.find((r) => r.bookmaker)?.bookmaker;

  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => {
        const max = Math.max(...g.rows.map((r) => r.prob));
        return (
          <section key={g.title} className="market-group">
            <header className="market-group__head">
              <h3 className="text-eyebrow" style={{ fontSize: 'var(--text-meta-size)' }}>{g.title}</h3>
              {g.aside}
              <span className="market-group__cols text-meta" aria-hidden>
                <span>Modelo</span>
                <span>Cuota</span>
              </span>
            </header>
            {g.rows.map((row) => (
              <Row key={row.key} row={row} rec={recs.get(row.key)} top={row.prob === max} />
            ))}
          </section>
        );
      })}
      <p className="text-meta" style={{ color: 'var(--text-dim)', lineHeight: 1.5 }}>
        La barra es la probabilidad del modelo y la marca vertical, la que exige la cuota. Si la barra
        pasa la marca, la cuota paga más de lo justo según el modelo. Es una estimación, no una garantía.
        {bookmaker ? ` Cuotas de ${bookmaker}.` : ''}
      </p>
    </div>
  );
};
