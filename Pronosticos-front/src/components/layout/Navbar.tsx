import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Menu, X, ChevronDown, User, LogOut, CheckCircle2, AlertTriangle } from 'lucide-react';
import { LoginModal } from '../ui/LoginModal';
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
  const { user, logout, notice, clearNotice } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginAsRegister, setLoginAsRegister] = useState(false);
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

  const openLogin = (asRegister = false) => {
    setLoginAsRegister(asRegister);
    setLoginOpen(true);
  };

  return (
    <>
      <nav className="nav-shell">
        <div className="nav-inner">
          <NavLink to="/" className="flex items-center flex-shrink-0 group" aria-label="Kronos — Inicio">
            <img
              src="/logo.png"
              alt="Kronos Predicciones de fútbol"
              className="h-9 sm:h-10 w-auto max-w-[min(200px,42vw)] object-contain object-left"
            />
          </NavLink>

          <div className="hidden md:flex items-center gap-6 absolute left-1/2 -translate-x-1/2">
            {NAV_LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={linkClass}>
                {l.label}
              </NavLink>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <div className="relative" ref={dropRef}>
                <button
                  onClick={() => setDropOpen((v) => !v)}
                  className="focus-ring hidden md:flex items-center gap-2 px-2 py-1.5 rounded-[var(--radius-md)] transition-colors hover:bg-white/[0.04]"
                  type="button"
                  aria-expanded={dropOpen}
                  aria-haspopup="menu"
                >
                  <div
                    className="w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center text-xs font-bold flex-shrink-0 text-mono"
                    style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    {initials}
                  </div>
                  <span className="text-sm font-semibold max-w-[100px] truncate" style={{ color: 'var(--text)' }}>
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
                    className="absolute right-0 top-full mt-2 w-48 overflow-hidden shadow-xl"
                    style={{
                      background: 'var(--surface)',
                      border: '1px solid var(--border2)',
                      borderRadius: 'var(--radius-md)',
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
                      className="w-full flex items-center gap-2 px-4 py-2.5 text-sm font-semibold transition hover:bg-white/[0.04]"
                      style={{ color: 'var(--text-muted)' }}
                      type="button"
                    >
                      <User size={14} /> Mi perfil
                    </button>
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-4 py-2.5 text-sm font-semibold transition hover:bg-white/[0.04]"
                      style={{ color: 'var(--danger)' }}
                      type="button"
                    >
                      <LogOut size={14} /> Cerrar sesión
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openLogin(false)}
                  className="focus-ring px-3 py-1.5 text-sm font-semibold transition-colors"
                  style={{
                    color: 'var(--text-muted)',
                    borderRadius: 'var(--radius-sm)',
                  }}
                >
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  onClick={() => openLogin(true)}
                  className="btn-primary"
                  style={{ height: '2.25rem', padding: '0 0.9rem', fontSize: '0.8125rem' }}
                >
                  Crear cuenta
                </button>
              </div>
            )}

            {user && (
              <NavLink
                to="/profile"
                className="focus-ring md:hidden w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center text-xs font-bold flex-shrink-0 text-mono"
                style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
                aria-label={`Mi perfil (${user.nombres})`}
              >
                {initials}
              </NavLink>
            )}

            <button
              type="button"
              className="focus-ring md:hidden p-2 rounded-[var(--radius-sm)] transition-colors"
              style={{ color: 'var(--text-muted)' }}
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Menú"
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="md:hidden pb-3 pt-1 space-y-0.5" onClick={() => setMenuOpen(false)}>
            {NAV_LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={mobileLinkClass}>
                {l.label}
              </NavLink>
            ))}
            {user ? (
              <>
                <p
                  className="px-3 pt-2 pb-1 text-meta truncate"
                  style={{ color: 'var(--text-dim)', borderTop: '1px solid var(--border)' }}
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
                  style={{ color: 'var(--accent)' }}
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
            <CheckCircle2 size={18} style={{ color: 'var(--success)', flexShrink: 0 }} aria-hidden />
          ) : (
            <AlertTriangle size={18} style={{ color: 'var(--accent)', flexShrink: 0 }} aria-hidden />
          )}
          <p className="flex-1 min-w-0">{notice.text}</p>
          {notice.kind === 'warning' && !user && (
            <button
              type="button"
              className="font-semibold focus-ring flex-shrink-0"
              style={{ color: 'var(--accent)', borderRadius: 'var(--radius-sm)' }}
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
            className="focus-ring p-1 flex-shrink-0"
            style={{ color: 'var(--text-muted)', borderRadius: 'var(--radius-sm)' }}
            onClick={clearNotice}
            aria-label="Cerrar aviso"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <LoginModal
        isOpen={loginOpen}
        onClose={() => setLoginOpen(false)}
        startInRegister={loginAsRegister}
      />
    </>
  );
};
