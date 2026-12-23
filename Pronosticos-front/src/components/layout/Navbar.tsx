import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, ChevronDown, User, LogOut, CheckCircle2, AlertTriangle } from 'lucide-react';
import { LoginModal } from '../ui/LoginModal';
import { ThemeToggle } from '../ui/ThemeToggle';
import { useAuth } from '../../context/useAuth';
import { initialsOf } from '../../lib/initials';
import { isDemo } from '../../lib/demo';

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
  const location = useLocation();
  /**
   * Móvil: un único menú lateral (hamburguesa) con perfil, navegación y cerrar sesión.
   * Escritorio: enlaces en la barra y menú de cuenta bajo el nombre.
   */
  const [openMenu, setOpenMenu] = useState<'nav' | 'account' | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const toggle = (menu: 'nav' | 'account') => setOpenMenu((m) => (m === menu ? null : menu));
  const closeMenus = () => setOpenMenu(null);

  // Al cambiar de página se cierra cualquier menú.
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    setOpenMenu(null);
  }

  // Los menús flotan sobre la página: se cierran al tocar fuera o con Escape.
  useEffect(() => {
    if (!openMenu) return;
    const onPointer = (e: PointerEvent) => {
      if (!navRef.current?.contains(e.target as Node)) setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    // El menú lateral tapa la página: sin scroll detrás, foco dentro y de vuelta a la hamburguesa al cerrar.
    const drawer = openMenu === 'nav';
    const scrollRoot = document.getElementById('app');
    const burger = burgerRef.current;
    if (drawer) {
      if (scrollRoot) scrollRoot.style.overflow = 'hidden';
      drawerRef.current?.querySelector<HTMLElement>('a, button')?.focus();
    }
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
      if (drawer) {
        if (scrollRoot) scrollRoot.style.overflow = '';
        burger?.focus();
      }
    };
  }, [openMenu]);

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

  const initials = user ? initialsOf(user.nombres) : '';

  const handleLogout = () => {
    closeMenus();
    logout();
    navigate('/');
  };

  const openLogin = (asRegister = false) => {
    closeMenus();
    openAuth({ register: asRegister });
  };

  return (
    <>
      <nav className="nav-shell" ref={navRef}>
        <div className="nav-inner">
          {/* Logo provisional: el símbolo (con fondo propio) + el nombre en texto, legible en ambos temas.
              logo.png tiene el texto en blanco y desaparece sobre el tema claro. */}
          <div className="flex items-center gap-1">
            {/* Móvil: la hamburguesa va a la izquierda del nombre y abre el único menú */}
            <div className="flex lg:hidden -ml-2">
              <button
                ref={burgerRef}
                type="button"
                className="icon-btn"
                onClick={() => toggle('nav')}
                aria-label="Abrir menú"
                aria-expanded={openMenu === 'nav'}
                aria-controls="nav-drawer"
              >
                <Menu size={22} />
              </button>
            </div>
            <NavLink to="/" className="nav-logo focus-ring rounded-[var(--radius-sm)]" aria-label="Kronos — Inicio">
              <img src="/logo-mark.png" alt="" className="nav-logo__mark hidden lg:block" />
              <span className="nav-logo__word" aria-hidden>KRONOS</span>
            </NavLink>
          </div>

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
              <div className="relative hidden lg:block">
                {/* Cuenta: solo avatar en móvil; avatar + nombre en escritorio */}
                <button
                  onClick={() => toggle('account')}
                  className="focus-ring flex items-center gap-2 px-2 min-h-[44px] rounded-[var(--radius-md)] transition-colors hover:bg-[var(--hover)]"
                  type="button"
                  aria-expanded={openMenu === 'account'}
                  aria-haspopup="menu"
                  aria-controls="account-menu"
                  aria-label={`Cuenta de ${user.nombres}`}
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
                    className={`transition-transform ${openMenu === 'account' ? 'rotate-180' : ''}`}
                    aria-hidden
                  />
                </button>

                {openMenu === 'account' && (
                  <div id="account-menu" className="nav-popover nav-popover--account fade-in" role="menu" aria-label="Cuenta">
                    <div className="nav-popover__who">
                      <span className="avatar" aria-hidden>{initials}</span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold" style={{ color: 'var(--text)', fontSize: 'var(--text-control-size)' }}>
                          {user.nombres}
                        </span>
                        <span className="block truncate text-meta">{user.correo}</span>
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        closeMenus();
                        navigate('/profile');
                      }}
                      className="nav-popover__item"
                      type="button"
                      role="menuitem"
                    >
                      <User size={16} aria-hidden /> Mi perfil
                    </button>
                    <button
                      onClick={handleLogout}
                      className="nav-popover__item is-danger"
                      type="button"
                      role="menuitem"
                    >
                      <LogOut size={16} aria-hidden /> Cerrar sesión
                    </button>
                  </div>
                )}
              </div>
            ) : isDemo ? null : (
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

          </div>
        </div>

        {/* Móvil: menú lateral desde la izquierda, a todo el alto, sin ocupar todo el ancho */}
        {openMenu === 'nav' && (
          <>
            <div className="nav-backdrop lg:hidden" onClick={closeMenus} aria-hidden />
            <div
              ref={drawerRef}
              id="nav-drawer"
              className="nav-drawer lg:hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Menú"
            >
              <div className="nav-drawer__top">
                {user ? (
                  <NavLink to="/profile" className="nav-drawer__profile" onClick={closeMenus} aria-label={`Mi perfil: ${user.nombres}`}>
                    <span className="avatar nav-drawer__avatar" aria-hidden>{initials}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold" style={{ color: 'var(--text)', fontSize: 'var(--text-read-size)' }}>
                        {user.nombres}
                      </span>
                      <span className="block truncate text-meta">Ver perfil</span>
                    </span>
                  </NavLink>
                ) : (
                  <span className="nav-logo__word px-2" aria-hidden>KRONOS</span>
                )}
                <button type="button" className="icon-btn flex-shrink-0" onClick={closeMenus} aria-label="Cerrar menú">
                  <X size={20} />
                </button>
              </div>

              <nav className="nav-drawer__links" aria-label="Secciones">
                {NAV_LINKS.map((l) => (
                  <NavLink key={l.to} to={l.to} end={l.end} className={mobileLinkClass} onClick={closeMenus}>
                    {l.label}
                  </NavLink>
                ))}
              </nav>

              <div className="nav-drawer__bottom">
                {user ? (
                  <button type="button" className="nav-popover__item is-danger" onClick={handleLogout}>
                    <LogOut size={18} aria-hidden /> Cerrar sesión
                  </button>
                ) : isDemo ? null : (
                  <div className="flex flex-col gap-2">
                    <button type="button" className="btn-primary w-full" onClick={() => openLogin(true)}>
                      Crear cuenta
                    </button>
                    <button type="button" className="btn-secondary w-full" onClick={() => openLogin(false)}>
                      Iniciar sesión
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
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
