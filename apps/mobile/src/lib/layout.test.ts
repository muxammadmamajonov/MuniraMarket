import { describe, expect, it } from 'vitest';
import { fitColumns, tileWidth } from './layout';

describe('fitColumns', () => {
  const home = { padding: 16, gap: 12, minTile: 72, min: 2 };
  const columns = (width: number, fontScale: number) =>
    fitColumns({ ...home, width, fontScale, max: width >= 600 ? 6 : 4 });

  it('keeps four category tiles on common phones at the default text size', () => {
    expect(columns(360, 1)).toBe(4);
    expect(columns(375, 1)).toBe(4);
    expect(columns(402, 1)).toBe(4);
    expect(columns(440, 1)).toBe(4);
  });

  it('drops columns as the text grows, never below the minimum', () => {
    expect(columns(402, 1.353)).toBe(3);
    expect(columns(402, 1.786)).toBe(2);
    expect(columns(402, 3.571)).toBe(2);
  });

  it('ignores text smaller than the default and respects the maximum', () => {
    expect(columns(402, 0.8)).toBe(4);
    expect(columns(1200, 1)).toBe(6);
  });
});

describe('tileWidth', () => {
  it('splits the space left by the padding and gaps', () => {
    expect(tileWidth(402, 16, 12, 2)).toBe(179);
  });
});
