import { getLocales } from 'expo-localization';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { resolveLanguage, setLanguage, t, type AppLanguage } from './core';

const LanguageContext = createContext<AppLanguage>('en');

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, update] = useState<AppLanguage>(() => {
    const initial = resolveLanguage(getLocales());
    setLanguage(initial);
    return initial;
  });
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        const next = resolveLanguage(getLocales());
        setLanguage(next);
        update(next);
      }
    });
    return () => subscription.remove();
  }, []);
  return <LanguageContext.Provider value={language}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const language = useContext(LanguageContext);
  return { language, t };
}
