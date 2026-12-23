import React, { useLayoutEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { DemoBanner } from './DemoBanner';
import { Navbar } from './Navbar';
import { isDemo } from '../../lib/demo';

export const Layout: React.FC = () => {
  const { pathname } = useLocation();
  // El scroll vive en #app, no en window: el navegador no lo reinicia al cambiar
  // de página. Solo por ruta: ?match= y ?league= conservan la posición.
  useLayoutEffect(() => {
    document.getElementById('app')?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div id="app" className="h-full w-full overflow-x-hidden overflow-y-auto">
      {isDemo && <DemoBanner />}
      <Navbar />
      <div className="page-shell">
        <Outlet />
        <footer className="app-footer" role="contentinfo">
          <p>
            Kronos publica estimaciones estadísticas, no consejos de apuesta.{' '}
            <Link to="/politicas" className="underline focus-ring rounded-sm">
              Políticas
            </Link>
          </p>
        </footer>
      </div>
    </div>
  );
};
