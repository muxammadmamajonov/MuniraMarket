import { afterEach, describe, expect, it } from 'vitest';
import { lockPageScroll } from './scroll-lock';

afterEach(() => {
  document.body.style.overflow = '';
});

describe('lockPageScroll', () => {
  it('locks the page and restores what was there', () => {
    document.body.style.overflow = 'clip';
    const release = lockPageScroll();
    expect(document.body.style.overflow).toBe('hidden');
    release();
    expect(document.body.style.overflow).toBe('clip');
  });

  it('unlocks when overlapping dialogs close in the order they opened', () => {
    // The address sheet opens the map: the map locks before the sheet has finished closing.
    const sheet = lockPageScroll();
    const map = lockPageScroll();
    sheet();
    expect(document.body.style.overflow).toBe('hidden');
    map();
    expect(document.body.style.overflow).toBe('');
  });

  it('counts a release only once', () => {
    const first = lockPageScroll();
    const second = lockPageScroll();
    first();
    first();
    expect(document.body.style.overflow).toBe('hidden');
    second();
    expect(document.body.style.overflow).toBe('');
  });
});
