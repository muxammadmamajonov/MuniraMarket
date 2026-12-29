import type { AppLocale } from './locale';

const NBSP = ' ';

const CURRENCY_SUFFIX: Record<AppLocale, string> = {
  uz: 'so‘m',
  ru: 'сум',
  en: 'so‘m',
};

/**
 * Formats a whole amount of UZS: `12500` -> `12 500 so‘m` (uz/en) or `12 500 сум` (ru), with
 * U+00A0 between the groups and before the suffix so a price never wraps.
 *
 * Same rules as the web's `formatUZS` (packages/ui/src/format-uzs.ts), copied rather than imported
 * because that package is a React DOM component library. No `Intl`: Hermes does not guarantee ICU
 * data for `uz`.
 *
 * @throws {RangeError} if `amount` is not a safe integer.
 */
export function formatUZS(amount: number, locale: AppLocale): string {
  if (!Number.isSafeInteger(amount)) {
    throw new RangeError(
      `formatUZS expects a safe integer amount of UZS, received ${String(amount)}`,
    );
  }
  const absolute = Math.abs(amount) || 0;
  const grouped = String(absolute).replace(/\B(?=(\d{3})+$)/g, NBSP);
  const sign = amount < 0 ? '-' : '';
  return `${sign}${grouped}${NBSP}${CURRENCY_SUFFIX[locale]}`;
}
