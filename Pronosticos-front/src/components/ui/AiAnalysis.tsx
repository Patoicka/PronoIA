import React, { useEffect, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import { getMatchAnalysis, peekMatchAnalysis, type MatchAnalysis } from '../../lib/analysisApi';

const boxStyle: React.CSSProperties = {
  background: 'var(--surface2)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-md)',
};

/** Solo se avisa cuando el usuario puede hacer algo distinto (esperar a mañana). */
const REASON_NOTE: Partial<Record<NonNullable<MatchAnalysis['reason']>, string>> = {
  user_limit: 'Llegaste al límite diario de análisis con IA; mañana se renueva.',
};

const Block: React.FC<{ text: string; footnote?: string; busy?: boolean }> = ({ text, footnote, busy }) => (
  <div className="px-3 py-3" style={boxStyle} aria-busy={busy || undefined}>
    <p
      className="text-meta uppercase tracking-wider font-bold mb-2 flex items-center gap-1.5"
      style={{ color: 'var(--accent)' }}
    >
      <TrendingUp size={12} /> Análisis
    </p>
    <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
      {text}
    </p>
    {footnote && (
      <p className="text-meta mt-2" style={{ color: 'var(--text-dim)' }}>
        {footnote}
      </p>
    )}
  </div>
);

/**
 * Un solo bloque de análisis por partido.
 * - Con sesión: texto redactado con IA, pedido al abrir la pestaña (el back lo
 *   genera una vez por partido). Si no hay IA disponible, el resumen del modelo.
 * - Sin sesión: el resumen automático del modelo.
 */
export const AiAnalysis: React.FC<{ matchId?: number; fallback?: string }> = ({ matchId, fallback }) => {
  const { user } = useAuth();
  // Solo con sesión hay id que consultar.
  const fetchId = user ? matchId : undefined;
  const [result, setResult] = useState<{ id: number; data: MatchAnalysis | null } | null>(() => {
    const hit = fetchId != null ? peekMatchAnalysis(fetchId) : undefined;
    return hit && fetchId != null ? { id: fetchId, data: hit } : null;
  });

  useEffect(() => {
    if (fetchId == null) return;
    let cancelled = false;
    getMatchAnalysis(fetchId)
      .then((data) => {
        if (!cancelled) setResult({ id: fetchId, data });
      })
      .catch(() => {
        if (!cancelled) setResult({ id: fetchId, data: null });
      });
    return () => {
      cancelled = true;
    };
  }, [fetchId]);

  if (fetchId == null) return fallback ? <Block text={fallback} /> : null;

  const current = result?.id === fetchId ? result : null;
  if (!current) return <Block text="Preparando el análisis…" busy />;

  const data = current.data;
  if (data?.source === 'ai') {
    return <Block text={data.text} footnote="Redactado con IA a partir de los datos del modelo." />;
  }
  const text = data?.text || fallback;
  if (!text) return null;
  return <Block text={text} footnote={data?.reason ? REASON_NOTE[data.reason] : undefined} />;
};
