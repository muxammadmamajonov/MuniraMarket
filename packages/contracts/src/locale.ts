/** Languages the storefront is translated into. */
export const SUPPORTED_LOCALES = ['uz', 'ru', 'en'] as const;

/**
 * Languages an account can be saved in (the API's `Language`): the ones the Telegram bot writes in
 * and the back office is translated into. English is a storefront view only, kept in the cookie.
 */
export const ACCOUNT_LANGUAGES = ['uz', 'ru'] as const;

export type AccountLanguage = (typeof ACCOUNT_LANGUAGES)[number];

export function isAccountLanguage(value: unknown): value is AccountLanguage {
  return typeof value === 'string' && (ACCOUNT_LANGUAGES as readonly string[]).includes(value);
}

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'uz';

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

/** Name of the cookie that persists the visitor's chosen language (not localStorage). */
export const LOCALE_COOKIE = 'locale';

export interface NegotiateLocaleInput {
  /** Value of the `locale` cookie, if any. */
  cookie?: string | null | undefined;
  /** Raw `Accept-Language` header, if any. */
  acceptLanguage?: string | null | undefined;
}

/**
 * Picks the locale for a visitor: a valid `locale` cookie wins, then the best supported
 * `Accept-Language` entry (highest q-value, primary subtag only, so `ru-RU` -> `ru`), then
 * {@link DEFAULT_LOCALE}. English is only ever a choice (the cookie): many phones here are set to
 * English by people who shop in Uzbek or Russian. Pure and runtime-agnostic, so it is safe in
 * proxy/middleware.
 */
export function negotiateLocale(input: NegotiateLocaleInput): Locale {
  if (isLocale(input.cookie)) return input.cookie;

  const header = input.acceptLanguage;
  if (!header) return DEFAULT_LOCALE;

  const candidates: { locale: Locale; q: number; order: number }[] = [];
  header.split(',').forEach((part, order) => {
    const [tag = '', ...params] = part.trim().split(';');
    const primary = tag.trim().toLowerCase().split('-')[0] ?? '';
    if (!isAccountLanguage(primary)) return;

    let q = 1;
    for (const param of params) {
      const [key, value] = param.trim().split('=');
      if (key?.trim().toLowerCase() === 'q') {
        const parsed = Number(value);
        q = Number.isFinite(parsed) ? parsed : 0;
      }
    }
    if (q > 0) candidates.push({ locale: primary, q, order });
  });

  candidates.sort((a, b) => b.q - a.q || a.order - b.order);
  return candidates[0]?.locale ?? DEFAULT_LOCALE;
}
