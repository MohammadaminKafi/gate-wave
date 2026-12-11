import { createContext, useContext, useSyncExternalStore } from 'react';

/** Shared result of HeroUI's useTheme (it must be called exactly once per app). */
export const ThemeContext = createContext({
  theme: 'system',
  resolvedTheme: 'light',
  setTheme: () => {},
});

export const useAppTheme = () => useContext(ThemeContext);

function subscribeDomTheme(callback) {
  const mo = new MutationObserver(callback);
  mo.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme'],
  });
  return () => mo.disconnect();
}

/** Theme actually applied to <html> (changes after HeroUI's layout effect has run). */
export const useDomTheme = () =>
  useSyncExternalStore(
    subscribeDomTheme,
    () => document.documentElement.getAttribute('data-theme') ?? '',
    () => '',
  );
