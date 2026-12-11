import { createContext, useContext } from 'react';

/** Shared result of HeroUI's useTheme (it must be called exactly once per app). */
export const ThemeContext = createContext({
  theme: 'system',
  resolvedTheme: 'light',
  setTheme: () => {},
});

export const useAppTheme = () => useContext(ThemeContext);
