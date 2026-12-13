import React from 'react';
import { POLICY_SECTIONS, POLICY_VERSION } from '../data/policies';

function formatVersion(version: string): string {
  const d = new Date(`${version}T12:00:00`);
  return Number.isNaN(d.getTime())
    ? version
    : d.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Políticas de uso y privacidad; se aceptan al crear la cuenta. */
export const Policies: React.FC = () => (
  <section
    className="fade-in"
    style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', maxWidth: '46rem', width: '100%', marginInline: 'auto' }}
  >
    <div>
      <h1 className="text-title mb-0.5" style={{ fontSize: '1.5rem' }}>
        Políticas
      </h1>
      <p className="text-meta" style={{ color: 'var(--text-muted)' }}>
        Lo que necesitas saber para usar Kronos. Vigentes desde el {formatVersion(POLICY_VERSION)}.
      </p>
    </div>

    <nav aria-label="Secciones" className="flex flex-wrap gap-2">
      {POLICY_SECTIONS.map((s) => (
        <a
          key={s.id}
          href={`#${s.id}`}
          className="badge-soft focus-ring"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        >
          {s.title}
        </a>
      ))}
    </nav>

    {POLICY_SECTIONS.map((section) => (
      <article
        key={section.id}
        id={section.id}
        className="surface-depth px-4 py-4 sm:px-5"
        style={{ borderRadius: '0.875rem', scrollMarginTop: '5rem' }}
      >
        <h2 className="font-semibold mb-2" style={{ color: 'var(--text)', fontSize: '1rem' }}>
          {section.title}
        </h2>
        <div className="flex flex-col gap-2">
          {section.paragraphs.map((p, i) => (
            <p key={i} className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {p}
            </p>
          ))}
        </div>
      </article>
    ))}
  </section>
);
