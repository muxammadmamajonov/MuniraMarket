import { describe, expect, it } from 'vitest';
import { categoryTint } from './category-tint';

describe('categoryTint', () => {
  it('gives each aisle its colour, with or without the demo prefix', () => {
    expect(categoryTint('demo-mevalar-sabzavotlar')).toBe('leaf');
    expect(categoryTint('sut')).toBe('sky');
    expect(categoryTint('uy-gigiyena')).toBe('lilac');
    expect(categoryTint('demo-uy-rozgor')).toBe('mint');
  });

  it('falls back to the neutral colour', () => {
    expect(categoryTint('boshqa')).toBe('sand');
  });
});
