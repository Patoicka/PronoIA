import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { POLICY_SECTIONS, POLICY_VERSION } from '../data/policies';

function formatVersion(version: string): string {
  const d = new Date(`${version}T12:00:00`);
  return Number.isNaN(d.getTime())
    ? version
    : d.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
}

const num = (i: number) => String(i + 1).padStart(2, '0');

function goTo(e: React.MouseEvent<HTMLAnchorElement>, id: string) {
  e.preventDefault();
  // En móvil el índice es desplegable: se cierra al elegir para no tapar el texto.
  e.currentTarget.closest('details')?.removeAttribute('open');
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  history.replaceState(null, '', `#${id}`);
}

/** Sección visible ahora: la última cuyo título ya pasó el tercio superior de la pantalla. */
function useActiveSection(ids: string[]): string {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    const root = document.getElementById('app');
    const update = () => {
      const limit = window.innerHeight * 0.33;
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= limit) current = id;
      }
      setActive(current);
    };
    update();
    const target: HTMLElement | Window = root ?? window;
    target.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      target.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [ids]);
  return active;
}

const SECTION_IDS = POLICY_SECTIONS.map((s) => s.id);

/** Políticas de uso y privacidad; se aceptan al crear la cuenta. */
export const Policies: React.FC = () => {
  const active = useActiveSection(SECTION_IDS);

  const tocLinks = (
    <ol className="policy-toc__list">
      {POLICY_SECTIONS.map((s, i) => (
        <li key={s.id}>
          <a
            href={`#${s.id}`}
            className="policy-toc__link"
            aria-current={active === s.id ? 'location' : undefined}
            onClick={(e) => goTo(e, s.id)}
          >
            <span className="policy-toc__num">{num(i)}</span>
            {s.title}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <section className="policy-page fade-in">
      <header className="policy-page__header">
        <p className="text-eyebrow">Kronos</p>
        <h1 className="text-page-title mt-1">Políticas</h1>
        <p className="mt-2 measure" style={{ color: 'var(--text-muted)', fontSize: 'var(--text-read-size)' }}>
          Lo que necesitas saber para usar Kronos. Vigentes desde el {formatVersion(POLICY_VERSION)}.
        </p>
      </header>

      <div className="policy-layout">
        {/* Índice: fijo al lado en escritorio, desplegable en móvil */}
        <nav aria-label="Secciones de las políticas" className="policy-toc">
          <details className="policy-toc__mobile">
            <summary>
              En esta página
              <ChevronDown size={18} aria-hidden className="policy-toc__chevron" />
            </summary>
            {tocLinks}
          </details>
          <div className="policy-toc__desktop">
            <p className="text-eyebrow mb-2">En esta página</p>
            {tocLinks}
          </div>
        </nav>

        <div className="policy-body">
          {POLICY_SECTIONS.map((section, i) => (
            <article key={section.id} id={section.id} className="policy-section">
              <h2 className="policy-section__title">
                <span className="policy-section__num" aria-hidden>
                  {num(i)}
                </span>
                {section.title}
              </h2>
              {section.paragraphs.map((p, j) => (
                <p key={j} className="policy-section__p">
                  {p}
                </p>
              ))}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};
