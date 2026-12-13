import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/useTheme';

/** Botón de icono para alternar claro/oscuro (área táctil 44 × 44). */
export const ThemeToggle: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { theme, toggleTheme } = useTheme();
  const toDark = theme === 'light';
  return (
    <button
      type="button"
      className={`icon-btn ${className}`}
      onClick={toggleTheme}
      aria-label={toDark ? 'Activar tema oscuro' : 'Activar tema claro'}
      title={toDark ? 'Tema oscuro' : 'Tema claro'}
    >
      {toDark ? <Moon size={18} aria-hidden /> : <Sun size={18} aria-hidden />}
    </button>
  );
};
