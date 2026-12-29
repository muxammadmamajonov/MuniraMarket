import { describe, expect, it } from 'vitest';
import { previousPrice, productQueryString, stockState } from './catalog';
import { formatMessage } from './format-message';

describe('productQueryString', () => {
  it('omits unset values and encodes the rest', () => {
    expect(productQueryString({})).toBe('');
    expect(
      productQueryString({
        category: 'demo-non',
        inStock: true,
        page: 2,
        pageSize: 24,
        q: 'sut 1%',
      }),
    ).toBe('?category=demo-non&q=sut+1%25&in_stock=true&page=2&page_size=24');
    expect(productQueryString({ inStock: false, sort: 'price_asc' })).toBe('?sort=price_asc');
    expect(productQueryString({ onSale: true })).toBe('?on_sale=true');
    expect(productQueryString({ onSale: false })).toBe('');
  });
});

describe('stock helpers', () => {
  it('classifies stock like the web', () => {
    expect(stockState({ in_stock: false, stock_quantity: 0, weight_step_g: null })).toEqual({
      kind: 'out',
    });
    expect(stockState({ in_stock: true, stock_quantity: 3, weight_step_g: null })).toEqual({
      kind: 'low',
      count: 3,
      weighed: false,
    });
    expect(stockState({ in_stock: true, stock_quantity: 1500, weight_step_g: 500 })).toEqual({
      kind: 'low',
      count: 1500,
      weighed: true,
    });
    expect(stockState({ in_stock: true, stock_quantity: null, weight_step_g: null })).toEqual({
      kind: 'in',
    });
  });

  it('shows a previous price only when it is higher', () => {
    expect(previousPrice({ price_uzs: 100, old_price_uzs: 120 })).toBe(120);
    expect(previousPrice({ price_uzs: 100, old_price_uzs: 100 })).toBeNull();
    expect(previousPrice({ price_uzs: 100, old_price_uzs: null })).toBeNull();
  });
});

describe('formatMessage', () => {
  it('fills known placeholders and keeps unknown ones', () => {
    expect(formatMessage('Faqat {count} ta qoldi', { count: 3 })).toBe('Faqat 3 ta qoldi');
    expect(formatMessage('{a} {b}', { a: 'x' })).toBe('x {b}');
  });
});
