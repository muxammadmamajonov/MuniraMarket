import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from '@muniramarket/contracts';

/**
 * Languages of the app UI: whatever the storefront supports (`@muniramarket/contracts`) plus
 * English. Catalog data falls back to the Uzbek / Russian names when a product has no English
 * name (see `localize.ts`).
 */
export type AppLocale = (typeof SUPPORTED_LOCALES)[number] | 'en';

export const APP_LOCALES: readonly AppLocale[] = Array.from(
  new Set<AppLocale>([...SUPPORTED_LOCALES, 'en']),
);

export const DEFAULT_APP_LOCALE: AppLocale = DEFAULT_LOCALE;

export function isAppLocale(value: unknown): value is AppLocale {
  return typeof value === 'string' && (APP_LOCALES as readonly string[]).includes(value);
}

/**
 * First supported language among the device's preferred languages (ISO 639-1 codes, most
 * preferred first), else the default. `ru-RU` style tags are reduced to their primary subtag.
 */
export function pickDeviceLocale(languageCodes: readonly (string | null | undefined)[]): AppLocale {
  for (const code of languageCodes) {
    const primary = code?.trim().toLowerCase().split(/[-_]/)[0];
    if (isAppLocale(primary)) return primary;
  }
  return DEFAULT_APP_LOCALE;
}

/**
 * Locale segment for links to the website (`/<locale>/cart`). The site only serves the locales in
 * `SUPPORTED_LOCALES`; any other app language opens the site's default.
 */
export function websiteLocale(locale: AppLocale): string {
  return (SUPPORTED_LOCALES as readonly string[]).includes(locale) ? locale : DEFAULT_LOCALE;
}
