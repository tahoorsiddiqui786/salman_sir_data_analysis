import { createContext, useContext, useEffect } from 'react';
import { usePersisted } from './hooks.js';

const ThemeCtx = createContext({ theme: 'dark', toggle: () => {} });

export function ThemeProvider({ children }) {
  const [theme, setTheme] = usePersisted('dps.theme', 'dark');
  const [reduced, setReduced] = usePersisted('dps.reducedMotion', false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (reduced) document.documentElement.dataset.reducedMotion = 'true';
    else delete document.documentElement.dataset.reducedMotion;
  }, [reduced]);

  return (
    <ThemeCtx.Provider
      value={{
        theme,
        setTheme,
        toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
        reduced,
        setReduced,
      }}
    >
      {children}
    </ThemeCtx.Provider>
  );
}

export const useTheme = () => useContext(ThemeCtx);

/** The theme control that appears in every command bar and the marketing nav. */
export function ThemeToggle({ className = 'icon-btn focusable' }) {
  const { theme, toggle } = useTheme();
  return (
    <button
      type="button"
      className={className}
      onClick={toggle}
      title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      style={{ fontSize: 14 }}
    >
      {theme === 'dark' ? '◐' : '◑'}
    </button>
  );
}
