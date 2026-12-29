import type { ProductSummary } from '@muniramarket/contracts';

/**
 * What a signed-out customer tapped "add" on. The cart needs an account and signing in leaves the
 * page, so the choice waits in this tab and goes into the cart once they are back.
 */
export interface WantedItem {
  product: Pick<ProductSummary, 'id' | 'stock_quantity' | 'weight_step_g'>;
  quantity: number;
}

const KEY = 'mm-wanted';
/** Long enough to sign in, short enough that nothing forgotten turns up in the cart later. */
const MAX_AGE_MS = 15 * 60_000;

export function rememberWanted({ product, quantity }: WantedItem): void {
  const { id, stock_quantity, weight_step_g } = product;
  try {
    window.sessionStorage.setItem(
      KEY,
      JSON.stringify({ id, stock_quantity, weight_step_g, quantity, at: Date.now() }),
    );
  } catch {
    // No storage (private mode, full): they add it again after signing in.
  }
}

export function forgetWanted(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored either.
  }
}

const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) > 0;

/** The remembered item, once: reading it also forgets it. */
export function takeWanted(): WantedItem | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (raw === null) return null;
    window.sessionStorage.removeItem(KEY);
    const saved = JSON.parse(raw) as Record<string, unknown> | null;
    if (saved === null || typeof saved.id !== 'string' || !isCount(saved.quantity)) return null;
    if (typeof saved.at !== 'number' || Date.now() - saved.at > MAX_AGE_MS) return null;
    return {
      product: {
        id: saved.id,
        stock_quantity: typeof saved.stock_quantity === 'number' ? saved.stock_quantity : null,
        weight_step_g: isCount(saved.weight_step_g) ? saved.weight_step_g : null,
      },
      quantity: saved.quantity,
    };
  } catch {
    return null;
  }
}
