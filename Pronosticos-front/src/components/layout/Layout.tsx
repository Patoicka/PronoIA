import React from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';

export const Layout: React.FC = () => {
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
