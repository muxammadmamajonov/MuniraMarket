import { describe, expect, it } from 'vitest';
import {
  formatQuantity,
  formatWeight,
  isWeighed,
  maxSaleQuantity,
  quickWeights,
  salePrice,
  stepQuantity,
} from './sale';

const potatoes = { weight_step_g: 500, stock_quantity: 181_400 };
const nuts = { weight_step_g: 100, stock_quantity: 430 };
const milk = { weight_step_g: null, stock_quantity: 7 };

describe('goods sold by weight', () => {
  it('treats a product without the field as sold by the piece', () => {
    expect([isWeighed({}), isWeighed(milk), isWeighed(nuts)]).toEqual([false, false, true]);
  });

  it('caps a line at 50 kg or the stock, in whole steps', () => {
    expect(maxSaleQuantity(potatoes)).toBe(50_000);
    expect(maxSaleQuantity(nuts)).toBe(400);
    expect(maxSaleQuantity({ ...nuts, stock_quantity: null })).toBe(50_000);
    expect(maxSaleQuantity(milk)).toBe(7);
    expect(maxSaleQuantity({ ...milk, stock_quantity: null })).toBe(99);
  });

  it('steps to whole steps, also from a quantity between two', () => {
    expect(stepQuantity(1000, 500, 1)).toBe(1500);
    expect(stepQuantity(1300, 500, 1)).toBe(1500);
    expect(stepQuantity(1300, 500, -1)).toBe(1000);
    expect(stepQuantity(500, 500, -1)).toBe(0);
    expect(stepQuantity(1, 1, -1)).toBe(0);
    expect(stepQuantity(1, 1, 1)).toBe(2);
  });

  it('prices grams against the price per kg, rounding half up', () => {
    expect(salePrice(6900, 1500, true)).toBe(10_350);
    expect(salePrice(28_605, 100, true)).toBe(2861);
    expect(salePrice(28_604, 100, true)).toBe(2860);
    expect(salePrice(6900, 3, false)).toBe(20_700);
  });

  it('writes weights the way each language does', () => {
    expect(formatWeight(500, 'uz')).toBe('500\u00a0g');
    expect(formatWeight(1500, 'uz')).toBe('1,5\u00a0kg');
    expect(formatWeight(1500, 'ru')).toBe('1,5\u00a0кг');
    expect(formatWeight(1500, 'en')).toBe('1.5\u00a0kg');
    expect(formatWeight(2000, 'ru')).toBe('2\u00a0кг');
    expect(formatQuantity(3, false, 'uz')).toBe('3');
  });

  it('offers quick weights that can really be ordered', () => {
    expect(quickWeights(potatoes)).toEqual([500, 1000, 2000, 3000, 5000]);
    expect(quickWeights(nuts)).toEqual([100, 200, 300]);
    expect(quickWeights({ ...nuts, stock_quantity: 5000 })).toEqual([100, 200, 300, 500, 1000]);
    expect(quickWeights(milk)).toEqual([]);
  });
});
