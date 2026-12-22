import {
  MAX_LINE_QUANTITY,
  MAX_LINE_WEIGHT_G,
  isProductUnit,
  isWeighed,
  maxSaleQuantity,
  salePrice,
  saleStep,
  stepQuantity,
  type ProductSummary,
  type ProductUnit,
} from '@muniramarket/contracts';

/**
 * The phase-1 cart lives on the device only (no account, no server cart). Each line keeps a
 * snapshot of what the shopper saw so the cart renders offline; screens refresh the snapshot from
 * the API when they can (`refresh`). The total is an estimate: the server computes the real total
 * at checkout, which phase 1 hands over to the website.
 */

export interface CartProduct {
  id: string;
  slug: string;
  name_uz: string;
  name_ru: string;
  name_en?: string | null | undefined;
  price_uzs: number;
  unit: ProductUnit;
  /** Sold by weight in steps of this many grams: quantity and stock are grams, price per kg. */
  weight_step_g: number | null;
  image_url: string | null;
  stock_quantity: number | null;
  in_stock: boolean;
}

export interface CartLine {
  product: CartProduct;
  /** Pieces, or grams for goods sold by weight. */
  quantity: number;
}

export interface CartState {
  /** In the order they were first added. */
  lines: CartLine[];
}

export type CartAction =
  | { type: 'add'; product: CartProduct }
  | { type: 'increment'; productId: string }
  | { type: 'decrement'; productId: string }
  | { type: 'setQuantity'; productId: string; quantity: number }
  | { type: 'remove'; productId: string }
  | { type: 'refresh'; product: CartProduct }
  | { type: 'markUnavailable'; productId: string }
  | { type: 'clear' }
  | { type: 'hydrate'; state: CartState };

export const EMPTY_CART: CartState = { lines: [] };

/** Version of the persisted shape; bump it when {@link CartState} changes incompatibly. */
export const CART_STORAGE_VERSION = 1;

export function toCartProduct(product: ProductSummary & { name_en?: string | null }): CartProduct {
  return {
    id: product.id,
    slug: product.slug,
    name_uz: product.name_uz,
    name_ru: product.name_ru,
    name_en: product.name_en ?? null,
    price_uzs: product.price_uzs,
    unit: product.unit,
    weight_step_g: product.weight_step_g ?? null,
    image_url: product.image_url,
    stock_quantity: product.stock_quantity,
    in_stock: product.in_stock,
  };
}

function sameProduct(a: CartProduct, b: CartProduct): boolean {
  return (Object.keys(b) as (keyof CartProduct)[]).every((key) => a[key] === b[key]);
}

function clamp(quantity: number, product: CartProduct): number {
  return Math.max(0, Math.min(Math.trunc(quantity), maxSaleQuantity(product)));
}

/**
 * The line's quantity in the measure `next` is sold in. The shop can move a product to or from
 * sale by weight while it sits in a saved cart: 2 (kg) becomes 2000 (g), not two grams.
 */
function quantityFor(line: CartLine, next: CartProduct): number {
  if (isWeighed(line.product) === isWeighed(next)) return line.quantity;
  return isWeighed(next) ? line.quantity * 1000 : Math.ceil(line.quantity / 1000);
}

function next(line: CartLine, product: CartProduct, direction: 1 | -1): number {
  return stepQuantity(quantityFor(line, product), saleStep(product), direction);
}

function updateLine(
  state: CartState,
  productId: string,
  update: (line: CartLine) => CartLine | null,
): CartState {
  const index = state.lines.findIndex((line) => line.product.id === productId);
  const current = state.lines[index];
  if (current === undefined) return state;
  const next = update(current);
  if (next !== null && next.quantity === current.quantity && next.product === current.product) {
    return state;
  }
  const lines = [...state.lines];
  if (next === null || next.quantity <= 0) lines.splice(index, 1);
  else lines[index] = next;
  return { lines };
}

export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'add': {
      const existing = state.lines.find((line) => line.product.id === action.product.id);
      if (existing === undefined) {
        if (!action.product.in_stock) return state;
        return {
          lines: [...state.lines, { product: action.product, quantity: saleStep(action.product) }],
        };
      }
      return updateLine(state, action.product.id, (line) => ({
        product: action.product,
        quantity: Math.max(
          saleStep(action.product),
          clamp(next(line, action.product, 1), action.product),
        ),
      }));
    }
    case 'increment':
      return updateLine(state, action.productId, (line) => ({
        ...line,
        quantity: Math.max(line.quantity, clamp(next(line, line.product, 1), line.product)),
      }));
    case 'decrement':
      return updateLine(state, action.productId, (line) => ({
        ...line,
        quantity: next(line, line.product, -1),
      }));
    case 'setQuantity':
      if (!Number.isFinite(action.quantity)) return state;
      return updateLine(state, action.productId, (line) => ({
        ...line,
        quantity: clamp(action.quantity, line.product),
      }));
    case 'remove':
      return updateLine(state, action.productId, () => null);
    case 'refresh':
      // New price / stock from the API. The line stays even when the product ran out, so the
      // shopper sees what happened; the quantity is lowered to the new stock, never below one
      // step.
      return updateLine(state, action.product.id, (line) => {
        const product = sameProduct(line.product, action.product) ? line.product : action.product;
        return {
          product,
          quantity: Math.max(saleStep(product), clamp(quantityFor(line, product), product)),
        };
      });
    case 'markUnavailable':
      return updateLine(state, action.productId, (line) =>
        line.product.in_stock || line.product.stock_quantity !== 0
          ? { ...line, product: { ...line.product, in_stock: false, stock_quantity: 0 } }
          : line,
      );
    case 'clear':
      return state.lines.length === 0 ? state : EMPTY_CART;
    case 'hydrate':
      return action.state;
  }
}

export function quantityOf(state: CartState, productId: string): number {
  return state.lines.find((line) => line.product.id === productId)?.quantity ?? 0;
}

/** Lines that can be bought as they stand (in stock). */
export function isLineAvailable(line: CartLine): boolean {
  return line.product.in_stock;
}

/** Items in purchasable lines (tab badge): pieces, a line sold by weight being one item. */
export function cartItemCount(state: CartState): number {
  return state.lines.reduce(
    (sum, line) =>
      isLineAvailable(line) ? sum + (isWeighed(line.product) ? 1 : line.quantity) : sum,
    0,
  );
}

/** Estimated price of one line, in whole so'm. */
export function lineTotal({ product, quantity }: CartLine): number {
  return salePrice(product.price_uzs, quantity, isWeighed(product));
}

/** Estimated total of purchasable lines, in whole so'm. */
export function cartTotal(state: CartState): number {
  return state.lines.reduce(
    (sum, line) => (isLineAvailable(line) ? sum + lineTotal(line) : sum),
    0,
  );
}

export function serializeCart(state: CartState): string {
  return JSON.stringify({ version: CART_STORAGE_VERSION, lines: state.lines });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseProduct(value: unknown): CartProduct | null {
  if (!isRecord(value)) return null;
  const { id, slug, name_uz, name_ru, name_en, price_uzs, unit, image_url } = value;
  const { stock_quantity, in_stock, weight_step_g } = value;
  if (typeof id !== 'string' || id === '' || typeof slug !== 'string' || slug === '') return null;
  if (typeof name_uz !== 'string' || typeof name_ru !== 'string') return null;
  if (typeof price_uzs !== 'number' || !Number.isSafeInteger(price_uzs) || price_uzs < 0) {
    return null;
  }
  if (!isProductUnit(unit)) return null;
  if (image_url !== null && typeof image_url !== 'string') return null;
  if (stock_quantity !== null && (typeof stock_quantity !== 'number' || stock_quantity < 0)) {
    return null;
  }
  if (typeof in_stock !== 'boolean') return null;
  return {
    id,
    slug,
    name_uz,
    name_ru,
    name_en: typeof name_en === 'string' ? name_en : null,
    price_uzs,
    unit,
    // Absent in carts saved before goods were sold by weight.
    weight_step_g:
      typeof weight_step_g === 'number' && Number.isInteger(weight_step_g) && weight_step_g > 0
        ? weight_step_g
        : null,
    image_url,
    stock_quantity,
    in_stock,
  };
}

/**
 * Reads a persisted cart. Anything unreadable (corrupt JSON, other version) gives an empty cart;
 * individual malformed lines and duplicates are dropped, quantities are capped per line.
 */
export function parseCart(raw: string | null): CartState {
  if (raw === null) return EMPTY_CART;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return EMPTY_CART;
  }
  if (!isRecord(data) || data.version !== CART_STORAGE_VERSION || !Array.isArray(data.lines)) {
    return EMPTY_CART;
  }
  const seen = new Set<string>();
  const lines: CartLine[] = [];
  for (const entry of data.lines) {
    if (!isRecord(entry)) continue;
    const product = parseProduct(entry.product);
    const quantity = entry.quantity;
    if (product === null || seen.has(product.id)) continue;
    if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity < 1) continue;
    seen.add(product.id);
    const cap = isWeighed(product) ? MAX_LINE_WEIGHT_G : MAX_LINE_QUANTITY;
    lines.push({ product, quantity: Math.min(Math.trunc(quantity), cap) });
  }
  return { lines };
}
