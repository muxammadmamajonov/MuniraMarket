import { describe, expect, it } from 'vitest';
import { mosaicRows, mosaicSpans } from './mosaic';

describe('mosaicRows', () => {
  it('places every tile, two or three to a row, and never leaves one alone', () => {
    expect(mosaicRows(0)).toEqual([]);
    expect(mosaicRows(1)).toEqual([1]);
    for (let count = 2; count <= 40; count += 1) {
      const rows = mosaicRows(count);
      expect(rows.reduce((sum, size) => sum + size, 0)).toBe(count);
      expect(rows.every((size) => size === 2 || size === 3)).toBe(true);
    }
  });
});

describe('mosaicSpans', () => {
  it('fills every row to six columns', () => {
    for (let count = 1; count <= 40; count += 1) {
      const spans = mosaicSpans(Array.from({ length: count }, (_, n) => `Bo‘lim ${n}`));
      expect(spans).toHaveLength(count);
      let start = 0;
      for (const size of mosaicRows(count)) {
        const row = spans.slice(start, start + size);
        expect(row.reduce<number>((sum, span) => sum + span, 0)).toBe(6);
        start += size;
      }
    }
  });

  it('gives the longer name of the first pair the wide tile, and halves the next pair', () => {
    expect(mosaicSpans(['Non', 'Lavash va sendvichlar'])).toEqual([2, 4]);
    expect(mosaicSpans(['Lavash va sendvichlar', 'Non'])).toEqual([4, 2]);
    expect(mosaicSpans(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).toEqual([4, 2, 2, 2, 2, 3, 3]);
  });
});
