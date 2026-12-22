import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, isLocale, negotiateLocale } from './locale';

describe('admin locales', () => {
  it('are Uzbek and Russian only', () => {
    expect([...SUPPORTED_LOCALES]).toEqual(['uz', 'ru']);
    expect(isLocale('en')).toBe(false);
  });

  it('never negotiates English, which is a storefront language', () => {
    expect(negotiateLocale({ cookie: 'en' })).toBe(DEFAULT_LOCALE);
    expect(negotiateLocale({ cookie: 'en', acceptLanguage: 'en-US,ru;q=0.8' })).toBe('ru');
    expect(negotiateLocale({ acceptLanguage: 'en-US,en;q=0.9' })).toBe(DEFAULT_LOCALE);
  });

  it('keeps the cookie first, then the header', () => {
    expect(negotiateLocale({ cookie: 'ru', acceptLanguage: 'uz' })).toBe('ru');
    expect(negotiateLocale({ acceptLanguage: 'ru-RU' })).toBe('ru');
    expect(negotiateLocale({})).toBe(DEFAULT_LOCALE);
  });
});
