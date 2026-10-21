import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { T } from './i18n';
import type { Lang } from './i18n';

function initialLang(): Lang {
  try {
    const s = localStorage.getItem('wt-lang');
    if (s === 'ar' || s === 'en') return s;
  } catch {
    /* storage unavailable */
  }
  return 'en';
}

interface LangCtx {
  lang: Lang;
  t: (typeof T)[Lang];
  toggle: () => void;
}

const LangContext = createContext<LangCtx | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem('wt-lang', lang);
    } catch {
      /* storage unavailable */
    }
  }, [lang]);

  const value: LangCtx = {
    lang,
    t: T[lang],
    toggle: () => setLang((l) => (l === 'ar' ? 'en' : 'ar')),
  };
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang(): LangCtx {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error('useLang must be used inside LangProvider');
  return ctx;
}