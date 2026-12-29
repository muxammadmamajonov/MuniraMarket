import { isWeighed, saleStep, type Cart } from '@muniramarket/contracts';
import { toCartProduct, type CartLine, type CartState } from './cart';

/**
 * Keeps the phone's cart and the account's cart (shared with the website and the Mini App) equal.
 *
 * A three-way merge per product: `base` is what both sides had after the last sync. A quantity
 * that differs from the base was changed here and wins; otherwise the account's value is taken.
 * With no base (the first sync after signing in) nothing is lost: products of both carts stay, and
 * of two quantities the larger one.
 */
export type Quantities = Readonly<Record<string, number>>;

export type CartOp =
  | { kind: 'add'; productId: string; quantity: number }
  | { kind: 'set'; productId: string; quantity: number }
  | { kind: 'remove'; productId: string };

/** Lines the account can hold: one that ran out stays on the phone only, until it is back. */
function wanted(local: CartState): Record<string, number> {
  const result: Record<string, number> = {};
  for (const { product, quantity } of local.lines)
    if (product.in_stock) result[product.id] = quantity;
  return result;
}

export function quantitiesOf(cart: Cart): Record<string, number> {
  return Object.fromEntries(cart.items.map((line) => [line.product.id, line.quantity]));
}

/**
 * The requests that bring the account's cart up to date. `refused`: quantities the server has
 * already said no to; they are not sent again until the shopper changes them.
 */
export function planCartSync(
  base: Quantities | null,
  local: CartState,
  server: Quantities,
  refused: Quantities = {},
): CartOp[] {
  const here = wanted(local);
  const onPhone = new Set(local.lines.map((line) => line.product.id));
  const ops: CartOp[] = [];
  for (const [productId, quantity] of Object.entries(here)) {
    const there = server[productId];
    if (quantity === there || quantity === refused[productId]) continue;
    if (base === null) {
      if (there === undefined) ops.push({ kind: 'add', productId, quantity });
      else if (quantity > there) ops.push({ kind: 'set', productId, quantity });
    } else if (quantity !== base[productId]) {
      ops.push({ kind: there === undefined ? 'add' : 'set', productId, quantity });
    }
  }
  if (base !== null) {
    for (const productId of Object.keys(base)) {
      if (!onPhone.has(productId) && server[productId] !== undefined) {
        ops.push({ kind: 'remove', productId });
      }
    }
  }
  return ops;
}

/** Whether the shopper changed something the account does not know yet. */
export function hasLocalChanges(
  base: Quantities | null,
  local: CartState,
  refused: Quantities = {},
): boolean {
  if (base === null) return true;
  const here = wanted(local);
  const onPhone = new Set(local.lines.map((line) => line.product.id));
  return (
    Object.entries(here).some(([id, n]) => n !== base[id] && n !== refused[id]) ||
    Object.keys(base).some((id) => !onPhone.has(id))
  );
}

/**
 * The phone's cart after a sync. `before` is the cart the sync started from: a line the shopper
 * changed (or removed) while the requests ran keeps their change, and the next sync sends it.
 * Lines the server refused stay visible as unavailable instead of vanishing.
 */
export function applyServerCart(
  current: CartState,
  before: CartState,
  server: Cart,
  refused: Quantities = {},
): CartState {
  const was = new Map(before.lines.map((line) => [line.product.id, line.quantity]));
  const now = new Map(current.lines.map((line) => [line.product.id, line]));
  const changedMeanwhile = (id: string) => now.get(id)?.quantity !== was.get(id);
  const fromServer = new Map<string, CartLine>(
    server.items.map((line) => [
      line.product.id,
      { product: toCartProduct(line.product), quantity: line.quantity },
    ]),
  );

  const lines: CartLine[] = [];
  for (const line of current.lines) {
    const id = line.product.id;
    const there = fromServer.get(id);
    fromServer.delete(id);
    if (there !== undefined) {
      lines.push(changedMeanwhile(id) ? { ...there, quantity: line.quantity } : there);
    } else if (changedMeanwhile(id) || !line.product.in_stock) {
      lines.push(line);
    } else if (refused[id] === line.quantity) {
      lines.push({ ...line, product: { ...line.product, in_stock: false, stock_quantity: 0 } });
    }
  }
  // Added on the website or in the bot (and not just removed here).
  for (const [id, line] of fromServer) if (!was.has(id)) lines.push(line);
  return { lines };
}

/** What can still be bought when the asked quantity cannot: whole steps of the stock left. */
export function reducedQuantity(line: CartLine, available: number | null | undefined): number {
  if (typeof available !== 'number' || available <= 0) return 0;
  const step = isWeighed(line.product) ? saleStep(line.product) : 1;
  const quantity = Math.floor(available / step) * step;
  return quantity < line.quantity ? quantity : 0;
}
