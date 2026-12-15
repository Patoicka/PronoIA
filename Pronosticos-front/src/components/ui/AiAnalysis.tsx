import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, TrendingUp } from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import { getMatchAnalysis, getStoredAnalysis, peekMatchAnalysis, type MatchAnalysis } from '../../lib/analysisApi';

/** Solo se avisa cuando el usuario puede hacer algo distinto (esperar a mañana). */
const REASON_NOTE: Partial<Record<NonNullable<MatchAnalysis['reason']>, string>> = {
  user_limit: 'Llegaste al límite diario de análisis con IA; mañana se renueva.',
};

/**
 * Análisis del partido como vista previa: unas líneas con un degradado y un botón
 * centrado que despliega el texto completo (patrón «Leer más»).
 *
 * Coste: al abrir, con sesión, solo se consulta si el partido ya tiene análisis de IA
 * guardado (lectura, sin tokens); si lo tiene, la vista previa ya es ese texto. Generarlo
 * ocurre solo al pulsar «Leer análisis completo», una vez por partido para todos los
 * usuarios. Sin análisis guardado, la vista previa usa el resumen automático del modelo.
 */
export const AiAnalysis: React.FC<{ matchId?: number; fallback?: string }> = ({ matchId, fallback }) => {
  const { user } = useAuth();
  const fetchId = user ? matchId : undefined;
  const [expanded, setExpanded] = useState(false);
  const [result, setResult] = useState<{ id: number; data: MatchAnalysis | null } | null>(() => {
    const hit = fetchId != null ? peekMatchAnalysis(fetchId) : undefined;
    return hit && fetchId != null ? { id: fetchId, data: hit } : null;
  });
  const textRef = useRef<HTMLParagraphElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const [overflows, setOverflows] = useState(false);

  const current = fetchId != null && result?.id === fetchId ? result : null;
  const loading = expanded && fetchId != null && !current;

  // Al abrir: ¿ya hay análisis de IA guardado? Solo lectura, nunca genera.
  useEffect(() => {
    if (fetchId == null || current) return;
    let cancelled = false;
    getStoredAnalysis(fetchId)
      .then((data) => {
        if (!cancelled && data) setResult({ id: fetchId, data });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // Solo al montar o cambiar de partido; `current` no debe relanzarla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchId]);

  useEffect(() => {
    if (!expanded || fetchId == null || current) return;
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
  }, [expanded, fetchId, current]);

  const data = current?.data;
  const isAi = data?.source === 'ai';
  const text = isAi ? data.text : data?.text || fallback || '';
  const footnote = isAi
    ? 'Redactado con IA a partir de los datos del modelo.'
    : data?.reason
      ? REASON_NOTE[data.reason]
      : undefined;
  // Con sesión y sin texto de IA aún, desplegar trae el análisis completo aunque la vista previa sea corta.
  const canLoadMore = fetchId != null && !current;

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el || expanded) return;
    const check = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, expanded]);

  if (!text && !canLoadMore) return null;

  // Replegado siempre se recorta a 4 líneas: así se puede medir si el texto se desborda.
  const clamped = !expanded;
  const collapsible = canLoadMore || overflows || expanded;

  return (
    <section ref={sectionRef} className="flex flex-col gap-2.5 scroll-mt-4" aria-busy={loading || undefined}>
      <h3 className="text-eyebrow flex items-center gap-1.5" style={{ fontSize: 'var(--text-meta-size)' }}>
        <TrendingUp size={14} aria-hidden /> Análisis del partido
      </h3>
      <div className={`analysis-preview${clamped ? ' is-clamped' : ''}${clamped && collapsible ? ' has-more' : ''}${expanded ? ' is-expanded' : ''}`}>
        <p
          ref={textRef}
          id="match-analysis-text"
          className="analysis-preview__text"
          style={{ color: loading ? 'var(--text-muted)' : 'var(--text-body)' }}
        >
          {loading ? 'Preparando el análisis…' : text || 'Contexto del partido y explicación del pronóstico.'}
        </p>
        {expanded && footnote && !loading && (
          <p className="text-meta mt-2.5" style={{ color: 'var(--text-dim)' }}>
            {footnote}
          </p>
        )}
        {collapsible && (
          <div className="analysis-preview__action">
            <button
              type="button"
              className="analysis-preview__btn"
              aria-expanded={expanded}
              aria-controls="match-analysis-text"
              onClick={() => {
                // Al replegar un texto largo, vuelve al inicio del análisis para no quedar a media página.
                if (expanded) sectionRef.current?.scrollIntoView({ block: 'nearest' });
                setExpanded((v) => !v);
              }}
            >
              {expanded ? 'Mostrar menos' : canLoadMore ? 'Leer análisis completo' : 'Leer más'}
              <ChevronDown size={16} className={expanded ? 'rotate-180' : undefined} aria-hidden />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
