import { createContext, useContext, useState, type ReactNode } from 'react';
import type { SupportedLanguage } from '../types/api';

interface LanguageContextValue {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  isTeluguUI: boolean;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

const STORAGE_KEY = 'agriguide_preferred_language';

function readInitialLanguage(): SupportedLanguage {
  if (typeof window === 'undefined') return 'auto';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'te' || saved === 'auto') {
      return saved;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'auto';
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<SupportedLanguage>(readInitialLanguage);

  const setLanguage = (lang: SupportedLanguage) => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage persistence failures
    }
  };

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        isTeluguUI: language === 'te',
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider.');
  }
  return ctx;
}
