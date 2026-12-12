import { createContext } from 'react';

export interface AuthUser {
  id: number;
  nombres: string;
  apellidos: string;
  correo: string;
  telefono?: string | null;
  fecha_nacimiento?: string | null;
}

export interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  login: (token: string, user: AuthUser) => void;
  logout: () => void;
  updateUser: (user: AuthUser) => void;
}

export const AuthContext = createContext<AuthContextType | null>(null);
