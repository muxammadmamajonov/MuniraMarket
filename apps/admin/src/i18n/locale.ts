import {
  ACCOUNT_LANGUAGES,
  isAccountLanguage,
  negotiateLocale as negotiateStorefrontLocale,
  type AccountLanguage,
  type NegotiateLocaleInput,
} from '@muniramarket/contracts';

export { LOCALE_COOKIE } from '@muniramarket/contracts';

/** The back office is translated into the account languages only; English is storefront-only. */
export type Locale = AccountLanguage;

export const SUPPORTED_LOCALES = ACCOUNT_LANGUAGES;

export const isLocale = isAccountLanguage;

export const DEFAULT_LOCALE: Locale = 'uz';

/** The shared negotiation, with a locale this app does not have treated as absent. */
export function negotiateLocale({ cookie, acceptLanguage }: NegotiateLocaleInput): Locale {
  const locale = negotiateStorefrontLocale({
    cookie: isLocale(cookie) ? cookie : null,
    acceptLanguage,
  });
  return isLocale(locale) ? locale : DEFAULT_LOCALE;
}
