import React, { useEffect, useState } from 'react';
import { Lock, Sparkles, TrendingUp } from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import { getMatchAnalysis, peekMatchAnalysis, type MatchAnalysis } from '../../lib/analysisApi';

const boxStyle: React.CSSProperties = {
  background: 'var(--surface2)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-md)',
};

const REASON_NOTE: Partial<Record<NonNullable<MatchAnalysis['reason']>, string>> = {
  user_limit: 'Llegaste al límite diario de análisis nuevos con IA. Mañana se renueva; mientras, este es el resumen del modelo.',
  daily_limit: 'Hoy ya no quedan análisis nuevos con IA. Este es el resumen del modelo.',
  unavailable: 'El análisis con IA no está disponible ahora. Este es el resumen del modelo.',
};

const Block: React.FC<{ ai: boolean; text: string; note?: string }> = ({ ai, text, note }) => (
  <div className="px-3 py-3" style={boxStyle}>
    <p
      className="text-meta uppercase tracking-wider font-bold mb-2 flex items-center gap-1.5"
      style={{ color: 'var(--accent)' }}
    >
      {ai ? <Sparkles size={12} /> : <TrendingUp size={12} />}
      {ai ? 'Análisis con IA' : 'Análisis del modelo'}
    </p>
    <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
      {text}
    </p>
    {ai && (
      <p className="text-meta mt-2" style={{ color: 'var(--text-dim)' }}>
        Redactado con IA a partir de los datos del modelo.
      </p>
    )}
    {note && (
      <p className="text-meta mt-2" style={{ color: 'var(--text-dim)' }}>
        {note}
      </p>
    )}
  </div>
);

/**
 * Análisis narrativo del partido. Con sesión se pide al abrir la pestaña (no al
 * listar partidos) y el back lo genera una sola vez por partido. Sin sesión se
 * muestra el resumen automático y una invitación a crear cuenta.
 */
export const AiAnalysis: React.FC<{ matchId?: number; fallback?: string }> = ({ matchId, fallback }) => {
  const { user, openAuth } = useAuth();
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

  if (!user) {
    return (
      <>
        {fallback && <Block ai={false} text={fallback} />}
        <div
          className="px-3 py-3 flex items-start gap-3"
          style={{ ...boxStyle, border: '1px dashed var(--accent-border)' }}
        >
          <Lock size={16} className="flex-shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
          <div className="min-w-0">
            <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
              Análisis con IA de este partido
            </p>
            <p className="text-meta mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Explica en lenguaje claro por qué el modelo se inclina por un resultado.
            </p>
            <button
              type="button"
              className="focus-ring mt-2 text-sm font-bold"
              style={{ color: 'var(--accent)' }}
              onClick={() =>
                openAuth({ register: true, reason: 'Crea tu cuenta gratis para leer el análisis con IA.' })
              }
            >
              Crear cuenta gratis
            </button>
          </div>
        </div>
      </>
    );
  }

  const current = result?.id === matchId ? result : null;
  if (!current) {
    return (
      <div className="px-3 py-3" style={boxStyle} aria-busy="true">
        <p className="text-meta flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
          <Sparkles size={12} /> Preparando el análisis…
        </p>
      </div>
    );
  }

  const data = current.data;
  if (data?.source === 'ai') return <Block ai text={data.text} />;
  const text = data?.text || fallback;
  if (!text) return null;
  return <Block ai={false} text={text} note={data?.reason ? REASON_NOTE[data.reason] : undefined} />;
};
