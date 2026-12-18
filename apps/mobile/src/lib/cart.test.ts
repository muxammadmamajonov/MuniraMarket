import { describe, expect, it } from 'vitest';
import {
  EMPTY_CART,
  cartItemCount,
  cartReducer,
  cartTotal,
  parseCart,
  quantityOf,
  serializeCart,
  type CartProduct,
  type CartState,
} from './cart';

function product(overrides: Partial<CartProduct> = {}): CartProduct {
  return {
    id: 'p1',
    slug: 'olma',
    name_uz: 'Olma',
    name_ru: 'Яблоко',
    name_en: null,
    price_uzs: 12500,
    unit: 'kg',
    image_url: '/products/olma.webp',
    stock_quantity: null,
    in_stock: true,
    ...overrides,
  };
}

const apple = product();
const bread = product({ id: 'p2', slug: 'non', name_uz: 'Non', price_uzs: 4000, unit: 'piece' });

function withLines(...entries: [CartProduct, number][]): CartState {
  return { lines: entries.map(([p, quantity]) => ({ product: p, quantity })) };
}

describe('cartReducer', () => {
  it('adds a new line with quantity 1, then increments it', () => {
    let state = cartReducer(EMPTY_CART, { type: 'add', product: apple });
    expect(state.lines).toEqual([{ product: apple, quantity: 1 }]);
    state = cartReducer(state, { type: 'add', product: apple });
    expect(quantityOf(state, 'p1')).toBe(2);
  });

  it('does not add a product that is out of stock', () => {
    const state = cartReducer(EMPTY_CART, { type: 'add', product: product({ in_stock: false }) });
    expect(state).toBe(EMPTY_CART);
  });

  it('keeps the order lines were added in', () => {
    let state = cartReducer(EMPTY_CART, { type: 'add', product: apple });
    state = cartReducer(state, { type: 'add', product: bread });
    state = cartReducer(state, { type: 'increment', productId: 'p1' });
    expect(state.lines.map((line) => line.product.id)).toEqual(['p1', 'p2']);
  });

  it('caps the quantity at the tracked stock and at 99', () => {
    const limited = product({ stock_quantity: 2 });
    let state = withLines([limited, 2]);
    state = cartReducer(state, { type: 'increment', productId: 'p1' });
    expect(quantityOf(state, 'p1')).toBe(2);

    state = withLines([apple, 99]);
    const same = cartReducer(state, { type: 'increment', productId: 'p1' });
    expect(same).toBe(state);
    expect(
      quantityOf(cartReducer(state, { type: 'setQuantity', productId: 'p1', quantity: 250 }), 'p1'),
    ).toBe(99);
  });

  it('removes a line when it is decremented to zero', () => {
    const state = cartReducer(withLines([apple, 1], [bread, 3]), {
      type: 'decrement',
      productId: 'p1',
    });
    expect(state.lines.map((line) => line.product.id)).toEqual(['p2']);
  });

  it('sets, removes and clears', () => {
    let state = withLines([apple, 1], [bread, 1]);
    state = cartReducer(state, { type: 'setQuantity', productId: 'p2', quantity: 5.7 });
    expect(quantityOf(state, 'p2')).toBe(5);
    state = cartReducer(state, { type: 'setQuantity', productId: 'p2', quantity: 0 });
    expect(quantityOf(state, 'p2')).toBe(0);
    state = cartReducer(state, { type: 'remove', productId: 'p1' });
    expect(state.lines).toEqual([]);
    expect(cartReducer(withLines([apple, 1]), { type: 'clear' })).toEqual(EMPTY_CART);
  });

  it('ignores actions for products that are not in the cart', () => {
    const state = withLines([apple, 1]);
    expect(cartReducer(state, { type: 'increment', productId: 'nope' })).toBe(state);
    expect(cartReducer(state, { type: 'remove', productId: 'nope' })).toBe(state);
    expect(cartReducer(state, { type: 'setQuantity', productId: 'p1', quantity: Number.NaN })).toBe(
      state,
    );
  });

  it('refreshes the snapshot and lowers the quantity to the new stock', () => {
    const state = cartReducer(withLines([apple, 8]), {
      type: 'refresh',
      product: product({ price_uzs: 13000, stock_quantity: 3 }),
    });
    expect(state.lines[0]?.product.price_uzs).toBe(13000);
    expect(quantityOf(state, 'p1')).toBe(3);

    const soldOut = cartReducer(state, {
      type: 'refresh',
      product: product({ in_stock: false, stock_quantity: 0 }),
    });
    expect(quantityOf(soldOut, 'p1')).toBe(1);
  });

  it('adds against the newer snapshot after a restock', () => {
    const lastUnit = product({ stock_quantity: 1 });
    const restocked = product({ stock_quantity: 5 });
    const capped = cartReducer(withLines([lastUnit, 1]), { type: 'increment', productId: 'p1' });
    expect(quantityOf(capped, 'p1')).toBe(1);

    const state = cartReducer(withLines([lastUnit, 1]), { type: 'add', product: restocked });
    expect(quantityOf(state, 'p1')).toBe(2);
    expect(state.lines[0]?.product.stock_quantity).toBe(5);
  });

  it('keeps the same state when a refresh changes nothing', () => {
    const state = withLines([apple, 2]);
    expect(cartReducer(state, { type: 'refresh', product: { ...apple } })).toBe(state);
  });

  it('marks a vanished product unavailable, once', () => {
    const state = cartReducer(withLines([apple, 2]), { type: 'markUnavailable', productId: 'p1' });
    expect(state.lines[0]?.product.in_stock).toBe(false);
    expect(cartTotal(state)).toBe(0);
    expect(cartReducer(state, { type: 'markUnavailable', productId: 'p1' })).toBe(state);
  });
});

describe('totals', () => {
  it('counts units and sums prices of purchasable lines only', () => {
    const state = withLines([apple, 2], [bread, 3], [product({ id: 'p3', in_stock: false }), 4]);
    expect(cartItemCount(state)).toBe(5);
    expect(cartTotal(state)).toBe(2 * 12500 + 3 * 4000);
    expect(cartTotal(EMPTY_CART)).toBe(0);
  });
});

describe('persistence', () => {
  it('round-trips through serializeCart / parseCart', () => {
    const state = withLines([apple, 2], [bread, 1]);
    expect(parseCart(serializeCart(state))).toEqual(state);
  });

  it('returns an empty cart for missing, corrupt or foreign data', () => {
    expect(parseCart(null)).toEqual(EMPTY_CART);
    expect(parseCart('{not json')).toEqual(EMPTY_CART);
    expect(parseCart(JSON.stringify({ version: 99, lines: [] }))).toEqual(EMPTY_CART);
    expect(parseCart(JSON.stringify([1, 2]))).toEqual(EMPTY_CART);
  });

  it('drops malformed and duplicate lines and clamps quantities', () => {
    const raw = JSON.stringify({
      version: 1,
      lines: [
        { product: apple, quantity: 500 },
        { product: apple, quantity: 1 },
        { product: { ...bread, unit: 'box' }, quantity: 1 },
        { product: { ...bread, price_uzs: 10.5 }, quantity: 1 },
        { product: bread, quantity: 0 },
        'garbage',
      ],
    });
    expect(parseCart(raw)).toEqual(withLines([apple, 99]));
  });
});
