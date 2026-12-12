import React, { useState } from 'react';
import { AuthContext, type AuthUser } from './authState';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    try { return JSON.parse(localStorage.getItem('kronos_user') ?? 'null'); } catch { return null; }
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('kronos_token'));

  const login = (tk: string, u: AuthUser) => {
    localStorage.setItem('kronos_token', tk);
    localStorage.setItem('kronos_user', JSON.stringify(u));
    setToken(tk); setUser(u);
  };

  const logout = () => {
    localStorage.removeItem('kronos_token');
    localStorage.removeItem('kronos_user');
    setToken(null); setUser(null);
  };

  const updateUser = (u: AuthUser) => {
    localStorage.setItem('kronos_user', JSON.stringify(u));
    setUser(u);
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};
