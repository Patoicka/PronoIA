import { NavLink } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export function NotFound() {
  return (
    <section className="fade-in empty-state" style={{ marginTop: '2rem' }}>
      <p className="text-mono" style={{ color: 'var(--accent)', fontWeight: 700, fontSize: '0.8125rem' }}>
        404
      </p>
      <h1 className="text-title mt-1" style={{ fontSize: '1.25rem' }}>
        No encontramos esta página
      </h1>
      <p className="text-meta mt-2" style={{ color: 'var(--text-muted)' }}>
        Puede que el enlace esté mal escrito o que la página ya no exista.
      </p>
      <div className="flex flex-wrap justify-center gap-2 mt-4">
        <NavLink to="/predictions" className="btn-primary">
          Ver predicciones
          <ArrowRight size={16} />
        </NavLink>
        <NavLink
          to="/"
          className="focus-ring inline-flex items-center text-meta font-semibold"
          style={{
            height: '2.875rem',
            padding: '0 1.25rem',
            border: '1px solid var(--border)',
            borderRadius: '0.5rem',
            color: 'var(--text-muted)',
          }}
        >
          Ir al inicio
        </NavLink>
      </div>
    </section>
  );
}
