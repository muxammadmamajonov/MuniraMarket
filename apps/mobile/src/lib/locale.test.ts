import { describe, expect, it } from 'vitest';
import { APP_LOCALES, isAppLocale, pickDeviceLocale, websiteLocale } from './locale';

describe('app locales', () => {
  it('include the storefront locales and English, once each', () => {
    expect(APP_LOCALES).toContain('uz');
    expect(APP_LOCALES).toContain('ru');
    expect(APP_LOCALES).toContain('en');
    expect(new Set(APP_LOCALES).size).toBe(APP_LOCALES.length);
    expect(isAppLocale('de')).toBe(false);
  });

  it('picks the first supported device language', () => {
    expect(pickDeviceLocale(['de', 'ru-RU', 'uz'])).toBe('ru');
    expect(pickDeviceLocale(['en_US'])).toBe('en');
    expect(pickDeviceLocale([null, 'fr'])).toBe('uz');
    expect(pickDeviceLocale([])).toBe('uz');
  });

  it('maps app languages the website does not serve to its default', () => {
    expect(websiteLocale('uz')).toBe('uz');
    expect(websiteLocale('ru')).toBe('ru');
    expect(['uz', 'en']).toContain(websiteLocale('en'));
  });
});
