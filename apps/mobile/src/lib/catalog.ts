import type { CategoryNode, ProductSort, ProductSummary } from '@muniramarket/contracts';

/** Products per page in listings. The API allows at most 48. */
export const PAGE_SIZE = 24;

export interface ProductQuery {
  category?: string | undefined;
  q?: string | undefined;
  /** Only products that can be added to the cart now. */
  inStock?: boolean | undefined;
  sort?: ProductSort | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
}

/** Builds the `/products` query string; unset values are left out so API defaults apply. */
export function productQueryString(query: ProductQuery): string {
  const params = new URLSearchParams();
  if (query.category) params.set('category', query.category);
  if (query.q) params.set('q', query.q);
  if (query.inStock === true) params.set('in_stock', 'true');
  if (query.sort) params.set('sort', query.sort);
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.pageSize !== undefined) params.set('page_size', String(query.pageSize));
  const text = params.toString();
  return text === '' ? '' : `?${text}`;
}

/** Path from the root to the category with `slug` (inclusive), or `null` when it is not in the tree. */
export function findCategoryPath(
  tree: readonly CategoryNode[],
  slug: string,
): CategoryNode[] | null {
  for (const node of tree) {
    if (node.slug === slug) return [node];
    const below = findCategoryPath(node.children, slug);
    if (below !== null) return [node, ...below];
  }
  return null;
}

export type StockState = { kind: 'out' } | { kind: 'low'; count: number } | { kind: 'in' };

/** Below this many units a tracked product is flagged "only N left" (same as the web). */
const LOW_STOCK_THRESHOLD = 5;

export function stockState(
  product: Pick<ProductSummary, 'in_stock' | 'stock_quantity'>,
): StockState {
  if (!product.in_stock) return { kind: 'out' };
  const quantity = product.stock_quantity;
  if (quantity !== null && quantity <= LOW_STOCK_THRESHOLD) return { kind: 'low', count: quantity };
  return { kind: 'in' };
}

/** Per-line cap of the storefront cart. */
export const MAX_LINE_QUANTITY = 99;

/** Largest quantity the stepper offers: the 99-per-line cap, or the tracked stock if lower. */
export function maxQuantityFor(product: Pick<ProductSummary, 'stock_quantity'>): number {
  const stock = product.stock_quantity;
  return stock === null ? MAX_LINE_QUANTITY : Math.max(1, Math.min(MAX_LINE_QUANTITY, stock));
}

/** The previous price, only when it is really higher than today's. */
export function previousPrice(
  product: Pick<ProductSummary, 'price_uzs' | 'old_price_uzs'>,
): number | null {
  const old = product.old_price_uzs;
  return old !== null && old > product.price_uzs ? old : null;
}
