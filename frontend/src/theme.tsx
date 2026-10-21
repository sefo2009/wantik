import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useLang } from './lang';

export type Theme = 'light' | 'dark';

function initialTheme(): Theme {
  let theme: Theme = 'light';
  try {
    const s = localStorage.getItem('wt-theme');
    if (s === 'dark' || s === 'light') theme = s;
  } catch {
    /* storage unavailable */
  }
  document.documentElement.dataset.theme = theme;
  return theme;
}

interface ThemeCtx {
  theme: Theme;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeCtx | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('wt-theme', theme);
    } catch {
      /* storage unavailable */
    }
  }, [theme]);

  const value: ThemeCtx = {
    theme,
    toggle: () => setTheme((t) => (t === 'light' ? 'dark' : 'light')),
  };
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeCtx {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}

const LABELS = {
  en: { dark: 'Dark mode', light: 'Light mode' },
  ar: { dark: 'الوضع الليلي', light: 'الوضع العادي' },
} as const;

export function ThemeToggle({ floating = false }: { floating?: boolean }) {
  const { theme, toggle } = useTheme();
  const { lang } = useLang();
  const goingDark = theme === 'light';
  const label = goingDark ? LABELS[lang].dark : LABELS[lang].light;

  return (
    <button
      type="button"
      className={`pill${floating ? ' theme-float' : ''}`}
      onClick={toggle}
      aria-label={label}
    >
      {goingDark ? (
        <svg viewBox="0 0 24 24" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      )}
      {label}
    </button>
  );
}