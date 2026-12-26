import { describe, expect, it } from 'vitest';
import { formatUZS } from './format-uzs';

const NBSP = ' ';

describe('formatUZS', () => {
  it('groups thousands with no-break spaces and adds the localized suffix', () => {
    expect(formatUZS(12500, 'uz')).toBe(`12${NBSP}500${NBSP}so‘m`);
    expect(formatUZS(12500, 'ru')).toBe(`12${NBSP}500${NBSP}сум`);
    expect(formatUZS(12500, 'en')).toBe(`12${NBSP}500${NBSP}so‘m`);
  });

  it('handles small, large, zero and negative amounts', () => {
    expect(formatUZS(500, 'uz')).toBe(`500${NBSP}so‘m`);
    expect(formatUZS(1234567, 'uz')).toBe(`1${NBSP}234${NBSP}567${NBSP}so‘m`);
    expect(formatUZS(0, 'uz')).toBe(`0${NBSP}so‘m`);
    expect(formatUZS(-0, 'uz')).toBe(`0${NBSP}so‘m`);
    expect(formatUZS(-15000, 'ru')).toBe(`-15${NBSP}000${NBSP}сум`);
  });

  it('rejects fractions and non-finite values', () => {
    expect(() => formatUZS(12.5, 'uz')).toThrow(RangeError);
    expect(() => formatUZS(Number.NaN, 'uz')).toThrow(RangeError);
  });
});
