import React, { useCallback, useEffect, useState } from 'react';
import { AuthContext, type AuthNotice, type AuthPrompt, type AuthUser } from './authState';
import { apiUrl, setAuthToken } from '../lib/api';
import { isDemo } from '../lib/demo';

const TOKEN_KEY = 'kronos_token';
const USER_KEY = 'kronos_user';

const EXPIRED_NOTICE: AuthNotice = {
  kind: 'warning',
  text: 'Tu sesión caducó. Vuelve a iniciar sesión para entrar a tu perfil.',
};

/** `exp` del JWT en ms, sin verificar firma: solo para no mostrar como activa una sesión vencida. */
function tokenExpiry(token: string): number | null {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

function clearStorage() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  setAuthToken(null);
}

/** Sesión guardada, descartando la que ya venció. */
function readStoredSession(): { token: string | null; user: AuthUser | null; expired: boolean } {
  if (isDemo) return { token: null, user: null, expired: false };
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return { token: null, user: null, expired: false };
  const exp = tokenExpiry(token);
  if (exp !== null && exp <= Date.now()) {
    clearStorage();
    return { token: null, user: null, expired: true };
  }
  try {
    return { token, user: JSON.parse(localStorage.getItem(USER_KEY) ?? 'null'), expired: false };
  } catch {
    return { token, user: null, expired: false };
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [initial] = useState(() => {
    const session = readStoredSession();
    // Antes del primer render: las páginas piden datos ya con la sesión correcta.
    setAuthToken(session.token);
    return session;
  });
  const [user, setUser] = useState<AuthUser | null>(initial.user);
  const [token, setToken] = useState<string | null>(initial.token);
  const [notice, setNotice] = useState<AuthNotice | null>(initial.expired ? EXPIRED_NOTICE : null);
  const [authPrompt, setAuthPrompt] = useState<AuthPrompt | null>(null);

  const openAuth = useCallback((prompt?: Partial<AuthPrompt>) => {
    setAuthPrompt({ register: prompt?.register ?? false, reason: prompt?.reason });
  }, []);
  const closeAuth = useCallback(() => setAuthPrompt(null), []);

  const login = useCallback((tk: string, u: AuthUser) => {
    localStorage.setItem(TOKEN_KEY, tk);
    localStorage.setItem(USER_KEY, JSON.stringify(u));
    setAuthToken(tk);
    setToken(tk);
    setUser(u);
    setNotice(null);
  }, []);

  const logout = useCallback(() => {
    clearStorage();
    setToken(null);
    setUser(null);
  }, []);

  const updateUser = useCallback((u: AuthUser) => {
    localStorage.setItem(USER_KEY, JSON.stringify(u));
    setUser(u);
  }, []);

  const showNotice = useCallback((n: AuthNotice) => setNotice(n), []);
  const clearNotice = useCallback(() => setNotice(null), []);

  // Confirma con el servidor la sesión guardada: un token revocado o de otra
  // clave se descubre al abrir la app, no al guardar el perfil. Sin conexión
  // se mantiene la sesión.
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    fetch(apiUrl('/api/auth/me'), {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 401) {
          clearStorage();
          setToken(null);
          setUser(null);
          setNotice(EXPIRED_NOTICE);
          return;
        }
        if (res.ok) updateUser(await res.json());
      })
      .catch(() => {});
    return () => controller.abort();
  }, [token, updateUser]);

  // Caduca mientras la app está abierta: se cierra a la hora del `exp`.
  useEffect(() => {
    if (!token) return;
    const exp = tokenExpiry(token);
    if (exp === null) return;
    const id = window.setTimeout(() => {
      clearStorage();
      setToken(null);
      setUser(null);
      setNotice(EXPIRED_NOTICE);
    }, Math.max(0, Math.min(exp - Date.now(), 2 ** 31 - 1)));
    return () => window.clearTimeout(id);
  }, [token]);

  return (
    <AuthContext.Provider
      value={{
        user, token, login, logout, updateUser, notice, showNotice, clearNotice,
        authPrompt, openAuth, closeAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
