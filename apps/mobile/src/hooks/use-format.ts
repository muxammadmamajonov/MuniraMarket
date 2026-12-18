import type { ProductUnit } from '@muniramarket/contracts';

import { formatMessage } from '@/lib/format-message';
import { formatUZS } from '@/lib/format-uzs';
import { localizedName, type LocalizedNames } from '@/lib/localize';
import { useLocale } from '@/state/locale';

/** Locale-bound formatters for screens. */
export function useFormat() {
  const { locale, t } = useLocale();
  return {
    locale,
    t,
    price: (amount: number) => formatUZS(amount, locale),
    name: (item: LocalizedNames) => localizedName(item, locale),
    unit: (unit: ProductUnit) => t.units[unit],
    message: formatMessage,
  };
}
