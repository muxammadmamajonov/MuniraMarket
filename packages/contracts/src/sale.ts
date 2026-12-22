import type { Locale } from './locale';

/**
 * How a product is sold (ADR 0020). By the piece: quantities are whole pieces. By weight
 * (`weight_step_g` set): quantities and stock are grams, one step is `weight_step_g` grams and the
 * price is per kilogram. Every client uses these helpers, so they cannot disagree.
 */
export interface Sellable {
  weight_step_g: number | null;
  /** Sellable stock (pieces or grams); `null`: not tracked. */
  stock_quantity: number | null;
}

/** Most pieces of one product in an order. */
export const MAX_LINE_QUANTITY = 99;
/** The same cap for goods sold by weight: 50 kg. */
export const MAX_LINE_WEIGHT_G = 50_000;

/** Sold by weight? A missing field (an older API, an old saved cart) means by the piece. */
export function isWeighed(product: Partial<Pick<Sellable, 'weight_step_g'>>): boolean {
  return typeof product.weight_step_g === 'number';
}

/** What one tap on "+" adds, and the smallest quantity that can be ordered. */
export function saleStep(product: Pick<Sellable, 'weight_step_g'>): number {
  return product.weight_step_g ?? 1;
}

/** Largest quantity that can be ordered: the line cap, or the tracked stock if lower. */
export function maxSaleQuantity(product: Sellable): number {
  const step = saleStep(product);
  const cap = isWeighed(product) ? MAX_LINE_WEIGHT_G : MAX_LINE_QUANTITY;
  if (product.stock_quantity === null) return cap;
  return Math.max(step, Math.min(cap, Math.floor(product.stock_quantity / step) * step));
}

/** The next whole step above (`1`) or below (`-1`) `quantity`; going below one step gives 0. */
export function stepQuantity(quantity: number, step: number, direction: 1 | -1): number {
  return direction === 1
    ? (Math.floor(quantity / step) + 1) * step
    : Math.max(0, (Math.ceil(quantity / step) - 1) * step);
}

/** Price of `quantity`, rounded like the server does. For display before the server answers. */
export function salePrice(priceUzs: number, quantity: number, weighed: boolean): number {
  return weighed ? Math.floor((priceUzs * quantity + 500) / 1000) : priceUzs * quantity;
}

const WEIGHT_UNITS: Readonly<Record<Locale, readonly [kg: string, g: string]>> = {
  uz: ['kg', 'g'],
  ru: ['кг', 'г'],
  en: ['kg', 'g'],
};

/** `500 g`, `1 kg`, `1,5 kg` (`1.5 kg` in English), with a no-break space before the unit. */
export function formatWeight(grams: number, locale: Locale): string {
  const [kg, g] = WEIGHT_UNITS[locale];
  if (Math.abs(grams) < 1000) return `${String(grams)}\u00a0${g}`;
  const text = String(grams / 1000);
  return `${locale === 'en' ? text : text.replace('.', ',')}\u00a0${kg}`;
}

/** A quantity as shoppers read it: `3` for pieces, `1,5 kg` for goods sold by weight. */
export function formatQuantity(quantity: number, weighed: boolean, locale: Locale): string {
  return weighed ? formatWeight(quantity, locale) : String(quantity);
}

const QUICK_WEIGHTS = [100, 200, 300, 500, 1000, 2000, 3000, 5000] as const;

/** Up to five one-tap weights for the product page, from the smallest order up; `[]`: by piece. */
export function quickWeights(product: Sellable): number[] {
  if (!isWeighed(product)) return [];
  const step = saleStep(product);
  const max = maxSaleQuantity(product);
  // Cheap staples go home by the kilo; for dearer goods the useful range is below one.
  const largest = step >= 500 ? 5000 : 1000;
  return QUICK_WEIGHTS.filter((weight) => weight % step === 0 && weight <= Math.min(max, largest));
}
