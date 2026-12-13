import React, { useLayoutEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';

export const Layout: React.FC = () => {
  const { pathname } = useLocation();
  // El scroll vive en #app, no en window: el navegador no lo reinicia al cambiar
  // de página. Solo por ruta: ?match= y ?league= conservan la posición.
  useLayoutEffect(() => {
    document.getElementById('app')?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div id="app" className="h-full w-full overflow-x-hidden overflow-y-auto">
      <Navbar />
      <div className="page-shell">
        <Outlet />
        <footer className="app-footer" role="contentinfo">
          <p>
            Kronos publica estimaciones estadísticas, no consejos de apuesta. Ningún modelo acierta
            siempre. Si apuestas, hazlo solo si eres mayor de edad y con dinero que puedas
            permitirte perder.
          </p>
        </footer>
      </div>
    </div>
  );
};
