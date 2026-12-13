import { NavLink } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export function NotFound() {
  return (
    <section className="fade-in empty-state" style={{ marginTop: '2rem' }}>
      <p className="text-mono" style={{ color: 'var(--text-muted)', fontWeight: 700, fontSize: 'var(--text-meta-size)' }}>
        404
      </p>
      <h1 className="text-section mt-1">
        No encontramos esta página
      </h1>
      <p className="text-meta mt-2" style={{ color: 'var(--text-muted)' }}>
        Puede que el enlace esté mal escrito o que la página ya no exista.
      </p>
      <div className="flex flex-wrap justify-center gap-2 mt-4">
        <NavLink to="/predictions" className="btn-primary">
          Ver predicciones
          <ArrowRight size={16} aria-hidden />
        </NavLink>
        <NavLink to="/" className="btn-secondary">
          Ir al inicio
        </NavLink>
      </div>
    </section>
  );
}
