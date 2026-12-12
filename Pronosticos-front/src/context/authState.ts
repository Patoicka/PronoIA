import { createContext } from 'react';

export interface AuthUser {
  id: number;
  nombres: string;
  apellidos: string;
  correo: string;
  telefono?: string | null;
  fecha_nacimiento?: string | null;
}

/** Aviso breve de la cuenta (registro correcto, sesión caducada…). */
export interface AuthNotice {
  kind: 'success' | 'warning';
  text: string;
}

export interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  login: (token: string, user: AuthUser) => void;
  logout: () => void;
  updateUser: (user: AuthUser) => void;
  notice: AuthNotice | null;
  showNotice: (notice: AuthNotice) => void;
  clearNotice: () => void;
}

export const AuthContext = createContext<AuthContextType | null>(null);
