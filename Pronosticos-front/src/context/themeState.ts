import { createContext } from 'react';

export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'kronos.theme';

/** Color de la barra del navegador por tema (debe coincidir con --theme-color). */
export const THEME_META_COLOR: Record<Theme, string> = {
  light: '#F1F4F8',
  dark: '#0B0E13',
};

export interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

export const ThemeContext = createContext<ThemeContextType | null>(null);
