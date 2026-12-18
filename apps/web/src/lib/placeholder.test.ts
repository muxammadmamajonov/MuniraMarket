import { describe, expect, it } from 'vitest';
import { TONE_COUNT, categoryTint, toneFor } from './placeholder';

describe('toneFor', () => {
  it('is deterministic and always inside the palette', () => {
    const keys = ['', 'a', '0b0e6a52-4c9e-4b1c-9d57-1f5f1d0a2c11', 'Демо', 'x'.repeat(500)];
    for (const key of keys) {
      const tone = toneFor(key);
      expect(tone).toBe(toneFor(key));
      expect(Number.isInteger(tone)).toBe(true);
      expect(tone).toBeGreaterThanOrEqual(0);
      expect(tone).toBeLessThan(TONE_COUNT);
    }
  });

  it('uses more than one tint across different keys', () => {
    const tones = new Set(Array.from({ length: 40 }, (_, index) => toneFor(`category-${index}`)));
    expect(tones.size).toBeGreaterThan(3);
  });
});

describe('categoryTint', () => {
  it('gives each aisle its own tint, with or without the demo prefix', () => {
    expect(categoryTint('demo-mevalar-sabzavotlar')).toBe('mm-tint-leaf');
    expect(categoryTint('sut')).toBe('mm-tint-sky');
    expect(categoryTint('uy-gigiyena')).toBe('mm-tint-lilac');
    expect(categoryTint('demo-uy-rozgor')).toBe('mm-tint-mint');
  });

  it('falls back to the neutral tint for a category it does not know', () => {
    expect(categoryTint('boshqa')).toBe('mm-tint-sand');
    expect(categoryTint('')).toBe('mm-tint-sand');
  });
});
