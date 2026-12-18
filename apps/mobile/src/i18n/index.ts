import type { AppLocale } from '@/lib/locale';
import { en } from './en';
import { ru } from './ru';
import type { Dictionary } from './types';
import { uz } from './uz';

export type { Dictionary } from './types';

export const DICTIONARIES: Record<AppLocale, Dictionary> = { uz, ru, en };

/** Language names shown in the switcher, each in its own language. */
export const LOCALE_NAMES: Record<AppLocale, string> = {
  uz: 'O‘zbekcha',
  ru: 'Русский',
  en: 'English',
};
