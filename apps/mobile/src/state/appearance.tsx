import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { Appearance } from 'react-native';

import { isThemeChoice, type ThemeChoice } from '@/lib/theme-choice';

const STORAGE_KEY = 'mm.theme';

interface AppearanceContextValue {
  choice: ThemeChoice;
  setChoice: (choice: ThemeChoice) => void;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

/** Tells the system, so that native bars, alerts, menus and the map's web view follow too. */
function apply(choice: ThemeChoice) {
  Appearance.setColorScheme(choice === 'system' ? 'auto' : choice);
}

/**
 * Light or dark mode as chosen in the profile; `system` (the default) follows the phone. Renders
 * nothing (the splash screen stays up) until the saved choice is read, so the app never flashes
 * in the other mode.
 */
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>('system');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .catch(() => null) // Storage unavailable: follow the phone.
      .then((saved) => {
        if (cancelled) return;
        if (isThemeChoice(saved) && saved !== 'system') {
          setChoiceState(saved);
          apply(saved);
        }
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setChoice = (next: ThemeChoice) => {
    setChoiceState(next);
    apply(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  };

  if (!ready) return null;
  return <AppearanceContext value={{ choice, setChoice }}>{children}</AppearanceContext>;
}

export function useAppearance(): AppearanceContextValue {
  const value = use(AppearanceContext);
  if (value === null) throw new Error('useAppearance must be used inside <AppearanceProvider>');
  return value;
}
