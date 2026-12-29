import {
  PRODUCT_SORTS,
  formatWeight,
  isWeighed,
  type CategoryNode,
  type Locale,
  type ProductSort,
  type ProductSummary,
} from '@muniramarket/contracts';
import { formatMessage } from '@/i18n/format';
import type { Dictionary } from '@/i18n';

/** Name in the page language. English is optional in the catalogue: without it, the Uzbek name. */
export function localizedName(
  item: { name_uz: string; name_ru: string; name_en?: string | null },
  locale: Locale,
): string {
  if (locale === 'ru') return item.name_ru;
  return locale === 'en' ? (item.name_en ?? item.name_uz) : item.name_uz;
}

export function localizedDescription(
  item: { description_uz: string | null; description_ru: string | null },
  locale: Locale,
): string | null {
  const text = locale === 'ru' ? item.description_ru : item.description_uz;
  return text !== null && text.trim() !== '' ? text : null;
}

/** Path from the root to the category with `slug` (inclusive), or `null` when it is not in the tree. */
export function findCategoryPath(tree: CategoryNode[], slug: string): CategoryNode[] | null {
  for (const node of tree) {
    if (node.slug === slug) return [node];
    const below = findCategoryPath(node.children, slug);
    if (below !== null) return [node, ...below];
  }
  return null;
}

/** The order a listing has until the shopper picks one: a search (`q`) shows the best match first. */
export function defaultSort(params: Readonly<Record<string, string>> = {}): ProductSort {
  return 'q' in params ? 'relevance' : 'newest';
}

/** The orders offered for a listing, its default first; only a search has a best match. */
export function sortOptions(params: Readonly<Record<string, string>> = {}): ProductSort[] {
  const others = PRODUCT_SORTS.filter((sort) => sort !== 'relevance');
  return 'q' in params ? ['relevance', ...others] : others;
}

/** Validates the `sort` query parameter; anything unknown falls back to the listing's default. */
export function parseSort(
  value: string | string[] | undefined,
  params: Readonly<Record<string, string>> = {},
): ProductSort {
  const first = Array.isArray(value) ? value[0] : value;
  return (sortOptions(params) as readonly string[]).includes(first ?? '')
    ? (first as ProductSort)
    : defaultSort(params);
}

/** `?stock=1` turns on the "in stock only" filter; anything else leaves it off. */
export function parseInStock(value: string | string[] | undefined): boolean {
  return firstParam(value) === '1';
}

/**
 * Listing URL with the given sort / filter; defaults are left out of the query and pagination
 * resets (a filter change makes the old page number meaningless).
 */
export function listingHref(
  basePath: string,
  state: { sort: ProductSort; inStock: boolean; page?: number },
  params: Readonly<Record<string, string>> = {},
): string {
  const search = new URLSearchParams(params);
  if (state.sort !== defaultSort(params)) search.set('sort', state.sort);
  if (state.inStock) search.set('stock', '1');
  if (state.page !== undefined && state.page > 1) search.set('page', String(state.page));
  const text = search.toString();
  return text === '' ? basePath : `${basePath}?${text}`;
}

/**
 * The previous price, only when the demo data really has one and it is higher than today's: a
 * stored `old_price_uzs` equal to or below the price is not a reduction and is never shown.
 */
export function previousPrice(
  product: Pick<ProductSummary, 'price_uzs' | 'old_price_uzs'>,
): number | null {
  const old = product.old_price_uzs;
  return old !== null && old > product.price_uzs ? old : null;
}

/** Validates the `page` query parameter: a positive integer, default 1. */
export function parsePage(value: string | string[] | undefined): number {
  const first = Array.isArray(value) ? value[0] : value;
  const parsed = Number(first);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1;
}

/** A single string search parameter (`?q=a&q=b` -> `a`). */
export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Stock states shown on cards and the product page. */
export type StockState =
  | { kind: 'out' }
  /** `count` pieces, or grams when `weighed`. */
  | { kind: 'low'; count: number; weighed: boolean }
  | { kind: 'in' };

/** At or below this many units (steps, for goods sold by weight) a tracked product is flagged "only N left". */
const LOW_STOCK_THRESHOLD = 3;

export function stockState(
  product: Pick<ProductSummary, 'in_stock' | 'stock_quantity' | 'weight_step_g'>,
): StockState {
  if (!product.in_stock) return { kind: 'out' };
  const quantity = product.stock_quantity;
  const threshold = LOW_STOCK_THRESHOLD * (product.weight_step_g ?? 1);
  if (quantity !== null && quantity <= threshold) {
    return { kind: 'low', count: quantity, weighed: isWeighed(product) };
  }
  return { kind: 'in' };
}

export function stockLabel(state: StockState, dict: Dictionary, locale: Locale): string {
  switch (state.kind) {
    case 'out':
      return dict.product.outOfStock;
    case 'low':
      return state.weighed
        ? formatMessage(dict.product.lowStockWeight, { weight: formatWeight(state.count, locale) })
        : formatMessage(dict.product.lowStock, { count: state.count });
    case 'in':
      return dict.product.inStock;
  }
}

/** Whether an old link points past the last page (goods were sold out or hidden since). */
export function isPastLastPage(page: number, totalPages: number): boolean {
  return totalPages > 0 && page > totalPages;
}
