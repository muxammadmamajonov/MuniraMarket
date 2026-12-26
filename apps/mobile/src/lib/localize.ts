import type { AppLocale } from './locale';

/**
 * Catalog items carry `name_uz` and `name_ru`; `name_en` is optional (newer API versions may send
 * it). Mirrors the web's `localizedName` (apps/web/src/lib/catalog.ts) and adds fallbacks: a
 * missing or blank translation falls back to the next language in {@link FALLBACK_ORDER}.
 */
export interface LocalizedNames {
  name_uz: string;
  name_ru: string;
  name_en?: string | null | undefined;
}

export interface LocalizedDescriptions {
  description_uz: string | null;
  description_ru: string | null;
  description_en?: string | null | undefined;
}

type Field = 'uz' | 'ru' | 'en';

const FALLBACK_ORDER: Record<AppLocale, readonly Field[]> = {
  uz: ['uz', 'ru', 'en'],
  ru: ['ru', 'uz', 'en'],
  en: ['en', 'uz', 'ru'],
};

function firstFilled(values: Record<Field, string | null | undefined>, locale: AppLocale) {
  for (const field of FALLBACK_ORDER[locale]) {
    const value = values[field];
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
  }
  return null;
}

/** Name in the app language, falling back to another language when it is missing or blank. */
export function localizedName(item: LocalizedNames, locale: AppLocale): string {
  return firstFilled({ uz: item.name_uz, ru: item.name_ru, en: item.name_en }, locale) ?? '';
}

/** Description in the app language (with fallbacks), or `null` when there is none at all. */
export function localizedDescription(
  item: LocalizedDescriptions,
  locale: AppLocale,
): string | null {
  return firstFilled(
    { uz: item.description_uz, ru: item.description_ru, en: item.description_en },
    locale,
  );
}
