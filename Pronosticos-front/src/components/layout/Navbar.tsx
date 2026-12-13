import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Menu, X, ChevronDown, User, LogOut, CheckCircle2, AlertTriangle } from 'lucide-react';
import { LoginModal } from '../ui/LoginModal';
import { ThemeToggle } from '../ui/ThemeToggle';
import { useAuth } from '../../context/useAuth';

const NAV_LINKS: {
  to: string;
  label: string;
  end?: boolean;
}[] = [
  { to: '/', label: 'Inicio', end: true },
  { to: '/predictions', label: 'Predicciones' },
  { to: '/results', label: 'Resultados' },
  { to: '/metodologia', label: 'Metodología' },
];

export const Navbar: React.FC = () => {
  const { user, logout, notice, clearNotice, authPrompt, openAuth, closeAuth } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [dropOpen, setDropOpen] = useState(false);
  const dropRef = useRef<HTMLDivElement>(null);

  // El menú de usuario se cierra al hacer clic fuera o con Escape.
  useEffect(() => {
    if (!dropOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (!dropRef.current?.contains(e.target as Node)) setDropOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [dropOpen]);

  // Los avisos de éxito se ocultan solos; los de sesión caducada esperan al usuario.
  useEffect(() => {
    if (notice?.kind !== 'success') return;
    const id = window.setTimeout(clearNotice, 5000);
    return () => window.clearTimeout(id);
  }, [notice, clearNotice]);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `nav-link ${isActive ? 'nav-link-active' : ''}`;

  const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
    `nav-link-mobile ${isActive ? 'nav-link-mobile-active' : ''}`;

  const initials = user
    ? `${user.nombres[0] ?? ''}${user.apellidos[0] ?? ''}`.toUpperCase()
    : '';

  const handleLogout = () => {
    setDropOpen(false);
    logout();
    navigate('/');
  };

  const openLogin = (asRegister = false) => openAuth({ register: asRegister });

  return (
    <>
      <nav className="nav-shell">
        <div className="nav-inner">
          {/* Logo provisional: el símbolo (con fondo propio) + el nombre en texto, legible en ambos temas.
              logo.png tiene el texto en blanco y desaparece sobre el tema claro. */}
          <NavLink to="/" className="nav-logo focus-ring rounded-[var(--radius-sm)]" aria-label="Kronos — Inicio">
            <img src="/logo-mark.png" alt="" className="nav-logo__mark" />
            <span className="nav-logo__word" aria-hidden>KRONOS</span>
          </NavLink>

          <div className="hidden lg:flex items-center gap-7 absolute left-1/2 -translate-x-1/2 h-full">
            {NAV_LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={linkClass}>
                {l.label}
              </NavLink>
            ))}
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <ThemeToggle />
            {user ? (
              <div className="relative" ref={dropRef}>
                <button
                  onClick={() => setDropOpen((v) => !v)}
                  className="focus-ring hidden lg:flex items-center gap-2 px-2 min-h-[44px] rounded-[var(--radius-md)] transition-colors hover:bg-[var(--hover)]"
                  type="button"
                  aria-expanded={dropOpen}
                  aria-haspopup="menu"
                >
                  <span className="avatar" aria-hidden>
                    {initials}
                  </span>
                  <span className="font-medium max-w-[120px] truncate" style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)' }}>
                    {user.nombres}
                  </span>
                  <ChevronDown
                    size={14}
                    style={{ color: 'var(--text-muted)' }}
                    className={`transition-transform ${dropOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {dropOpen && (
                  <div
                    className="absolute right-0 top-full mt-2 w-56 overflow-hidden"
                    style={{
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-md)',
                      boxShadow: 'var(--shadow-modal)',
                    }}
                  >
                    <div className="px-4 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
                      <p className="text-meta truncate" style={{ color: 'var(--text)', fontWeight: 700 }}>
                        {user.nombres} {user.apellidos}
                      </p>
                      <p className="text-meta truncate">{user.correo}</p>
                    </div>
                    <button
                      onClick={() => {
                        setDropOpen(false);
                        navigate('/profile');
                      }}
                      className="focus-ring w-full flex items-center gap-2 px-4 min-h-[44px] font-medium transition hover:bg-[var(--hover)]"
                      style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)' }}
                      type="button"
                    >
                      <User size={14} /> Mi perfil
                    </button>
                    <button
                      onClick={handleLogout}
                      className="focus-ring w-full flex items-center gap-2 px-4 min-h-[44px] font-medium transition hover:bg-[var(--hover)]"
                      style={{ color: 'var(--danger)', fontSize: 'var(--text-control-size)' }}
                      type="button"
                    >
                      <LogOut size={14} /> Cerrar sesión
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden lg:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openLogin(false)}
                  className="focus-ring px-3 min-h-[44px] font-semibold transition-colors hover:text-[var(--text)]"
                  style={{
                    color: 'var(--text-muted)',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: 'var(--text-control-size)',
                  }}
                >
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  onClick={() => openLogin(true)}
                  className="btn-primary"
                  style={{ minHeight: '2.5rem', padding: '0 1rem' }}
                >
                  Crear cuenta
                </button>
              </div>
            )}

            {/* .icon-btn fija display: la visibilidad responsive va en el contenedor */}
            <div className="flex lg:hidden items-center">
              {user && (
                <NavLink
                  to="/profile"
                  className="icon-btn"
                  aria-label={`Mi perfil (${user.nombres})`}
                >
                  <span className="avatar" aria-hidden>{initials}</span>
                </NavLink>
              )}
              <button
                type="button"
                className="icon-btn"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Menú"
                aria-expanded={menuOpen}
              >
                {menuOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
          </div>
        </div>

        {menuOpen && (
          <div className="lg:hidden pb-3 pt-1 space-y-0.5 nav-inner-pad" onClick={() => setMenuOpen(false)}>
            {NAV_LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={mobileLinkClass}>
                {l.label}
              </NavLink>
            ))}
            {user ? (
              <>
                <p
                  className="px-4 pt-3 pb-1 text-meta truncate"
                  style={{ color: 'var(--text-dim)', borderTop: '1px solid var(--line)' }}
                >
                  Sesión iniciada como{' '}
                  <span style={{ color: 'var(--text)', fontWeight: 600 }}>{user.nombres}</span>
                </p>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    navigate('/profile');
                  }}
                  className="nav-link-mobile w-full text-left"
                  type="button"
                >
                  Mi perfil
                </button>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    handleLogout();
                  }}
                  className="nav-link-mobile w-full text-left"
                  style={{ color: 'var(--danger)' }}
                  type="button"
                >
                  Cerrar sesión
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    openLogin(false);
                  }}
                  className="nav-link-mobile w-full text-left"
                  type="button"
                >
                  Iniciar sesión
                </button>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    openLogin(true);
                  }}
                  className="nav-link-mobile w-full text-left"
                  style={{ color: 'var(--text)', fontWeight: 600 }}
                  type="button"
                >
                  Crear cuenta
                </button>
              </>
            )}
          </div>
        )}
      </nav>

      {notice && (
        <div className="auth-notice fade-in" role={notice.kind === 'warning' ? 'alert' : 'status'}>
          {notice.kind === 'success' ? (
            <CheckCircle2 size={18} style={{ color: 'var(--value)', flexShrink: 0 }} aria-hidden />
          ) : (
            <AlertTriangle size={18} style={{ color: 'var(--danger)', flexShrink: 0 }} aria-hidden />
          )}
          <p className="flex-1 min-w-0">{notice.text}</p>
          {notice.kind === 'warning' && !user && (
            <button
              type="button"
              className="link-action focus-ring flex-shrink-0 min-h-[44px] px-1"
              style={{ borderRadius: 'var(--radius-sm)' }}
              onClick={() => {
                clearNotice();
                openLogin(false);
              }}
            >
              Iniciar sesión
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={clearNotice}
            aria-label="Cerrar aviso"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <LoginModal
        isOpen={!!authPrompt}
        onClose={closeAuth}
        startInRegister={authPrompt?.register ?? false}
        reason={authPrompt?.reason}
      />
    </>
  );
};
