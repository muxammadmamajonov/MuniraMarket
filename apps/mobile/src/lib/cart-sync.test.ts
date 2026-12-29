import type { Cart, ProductSummary } from '@muniramarket/contracts';
import { describe, expect, it } from 'vitest';
import type { CartProduct, CartState } from './cart';
import {
  applyServerCart,
  hasLocalChanges,
  planCartSync,
  quantitiesOf,
  reducedQuantity,
} from './cart-sync';

function product(id: string, overrides: Partial<CartProduct> = {}): CartProduct {
  return {
    id,
    slug: id,
    name_uz: id,
    name_ru: id,
    name_en: null,
    price_uzs: 1000,
    unit: 'piece',
    weight_step_g: null,
    image_url: null,
    stock_quantity: null,
    in_stock: true,
    ...overrides,
  };
}

function phone(...lines: [string, number, Partial<CartProduct>?][]): CartState {
  return {
    lines: lines.map(([id, quantity, overrides]) => ({
      product: product(id, overrides),
      quantity,
    })),
  };
}

function account(...lines: [string, number][]): Cart {
  return {
    items: lines.map(([id, quantity]) => ({
      product: product(id) as unknown as ProductSummary,
      quantity,
      issue: null,
      line_total_uzs: 1000 * quantity,
    })),
    item_count: lines.length,
    subtotal_uzs: 0,
    total_uzs: 0,
    has_issues: false,
  };
}

const ids = (state: CartState) => state.lines.map((l) => [l.product.id, l.quantity]);

describe('planCartSync', () => {
  it('loses nothing on the first sync: both carts stay, the larger quantity wins', () => {
    expect(planCartSync(null, phone(['a', 1], ['b', 5], ['c', 1]), { b: 2, c: 3, d: 1 })).toEqual([
      { kind: 'add', productId: 'a', quantity: 1 },
      { kind: 'set', productId: 'b', quantity: 5 },
    ]);
  });

  it('sends only what the shopper changed since the last sync', () => {
    const base = { a: 1, b: 2, c: 1 };
    // b changed here, a changed on the website, c removed here.
    expect(planCartSync(base, phone(['a', 1], ['b', 3]), { a: 4, b: 2, c: 1 })).toEqual([
      { kind: 'set', productId: 'b', quantity: 3 },
      { kind: 'remove', productId: 'c' },
    ]);
  });

  it('does not bring back what was removed on the website', () => {
    expect(planCartSync({ a: 1 }, phone(['a', 1]), {})).toEqual([]);
  });

  it('does not repeat a refused quantity, nor send a product that ran out', () => {
    const local = phone(['a', 9], ['b', 1, { in_stock: false }]);
    expect(planCartSync({}, local, {}, { a: 9 })).toEqual([]);
    expect(hasLocalChanges({}, local, { a: 9 })).toBe(false);
  });
});

describe('hasLocalChanges', () => {
  it('sees a new quantity and a removal', () => {
    expect(hasLocalChanges({ a: 1 }, phone(['a', 1]))).toBe(false);
    expect(hasLocalChanges({ a: 1 }, phone(['a', 2]))).toBe(true);
    expect(hasLocalChanges({ a: 1 }, phone())).toBe(true);
  });
});

describe('applyServerCart', () => {
  it('takes the account cart: website additions appear, website removals go', () => {
    const before = phone(['a', 1], ['b', 1]);
    expect(ids(applyServerCart(before, before, account(['a', 3], ['c', 2])))).toEqual([
      ['a', 3],
      ['c', 2],
    ]);
  });

  it('keeps a tap made while the requests ran', () => {
    const before = phone(['a', 1], ['b', 1]);
    const current = phone(['a', 2]);
    expect(ids(applyServerCart(current, before, account(['a', 1], ['b', 1])))).toEqual([['a', 2]]);
  });

  it('shows a refused line as unavailable instead of dropping it', () => {
    const before = phone(['a', 4]);
    const [line] = applyServerCart(before, before, account(), { a: 4 }).lines;
    expect(line).toMatchObject({ quantity: 4, product: { in_stock: false } });
  });

  it('is empty after the order took everything', () => {
    const before = phone(['a', 1], ['b', 2]);
    expect(applyServerCart(before, before, account())).toEqual({ lines: [] });
  });

  it('settles: a second sync has nothing left to send', () => {
    const local = phone(['a', 2], ['b', 1]);
    const server = account(['a', 2], ['b', 1], ['c', 1]);
    const merged = applyServerCart(local, local, server);
    const base = quantitiesOf(server);
    expect(hasLocalChanges(base, merged)).toBe(false);
    expect(planCartSync(base, merged, base)).toEqual([]);
  });
});

describe('reducedQuantity', () => {
  it('rounds down to what is sold: whole pieces, whole weight steps', () => {
    const [piece] = phone(['a', 5]).lines;
    const [weighed] = phone(['b', 1000, { unit: 'kg', weight_step_g: 100 }]).lines;
    expect(reducedQuantity(piece!, 3)).toBe(3);
    expect(reducedQuantity(weighed!, 750)).toBe(700);
  });

  it('is 0 when nothing is left, unknown, or not less than asked', () => {
    const [line] = phone(['a', 5]).lines;
    expect([0, null, undefined, 5, 8].map((n) => reducedQuantity(line!, n))).toEqual([
      0, 0, 0, 0, 0,
    ]);
  });
});
