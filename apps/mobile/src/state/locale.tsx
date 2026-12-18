import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { DICTIONARIES, type Dictionary } from '@/i18n';
import { isAppLocale, pickDeviceLocale, type AppLocale } from '@/lib/locale';

const STORAGE_KEY = 'mm.locale';

interface LocaleContextValue {
  locale: AppLocale;
  t: Dictionary;
  setLocale: (locale: AppLocale) => void;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function deviceLocale(): AppLocale {
  return pickDeviceLocale(getLocales().map((entry) => entry.languageCode));
}

/**
 * App language: the saved choice, else the device language when supported, else Uzbek. Renders
 * nothing (the splash screen stays up) until the saved choice has been read, so the UI never
 * flashes in the wrong language.
 */
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>(deviceLocale);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .catch(() => null) // Storage unavailable: keep the device language.
      .then((saved) => {
        if (cancelled) return;
        if (isAppLocale(saved)) setLocaleState(saved);
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setLocale = (next: AppLocale) => {
    setLocaleState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  };

  if (!ready) return null;

  return (
    <LocaleContext value={{ locale, t: DICTIONARIES[locale], setLocale }}>{children}</LocaleContext>
  );
}

export function useLocale(): LocaleContextValue {
  const value = use(LocaleContext);
  if (value === null) throw new Error('useLocale must be used inside <LocaleProvider>');
  return value;
}
