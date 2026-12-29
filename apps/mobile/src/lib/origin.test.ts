import { describe, expect, it } from 'vitest';
import {
  DEFAULT_API_ORIGIN,
  isSameOrigin,
  normalizeOrigin,
  resolveImageUrl,
  smallPhotoUrl,
} from './origin';

const ORIGIN = 'https://muniramarket.uz';

describe('resolveImageUrl', () => {
  it('resolves storefront paths against the origin', () => {
    expect(resolveImageUrl('/products/x.webp', ORIGIN)).toBe(`${ORIGIN}/products/x.webp`);
    expect(resolveImageUrl('products/x.webp', ORIGIN)).toBe(`${ORIGIN}/products/x.webp`);
    expect(resolveImageUrl('/categories/non.webp', `${ORIGIN}/`)).toBe(
      `${ORIGIN}/categories/non.webp`,
    );
  });

  it('keeps absolute http(s) URLs and upgrades protocol-relative ones', () => {
    expect(resolveImageUrl('https://cdn.example.com/a.png', ORIGIN)).toBe(
      'https://cdn.example.com/a.png',
    );
    expect(resolveImageUrl('//cdn.example.com/a.png', ORIGIN)).toBe(
      'https://cdn.example.com/a.png',
    );
  });

  it('returns null for missing, blank and non-http values', () => {
    expect(resolveImageUrl(null, ORIGIN)).toBeNull();
    expect(resolveImageUrl(undefined, ORIGIN)).toBeNull();
    expect(resolveImageUrl('  ', ORIGIN)).toBeNull();
    expect(resolveImageUrl('javascript:alert(1)', ORIGIN)).toBeNull();
    expect(resolveImageUrl('data:image/png;base64,AAAA', ORIGIN)).toBeNull();
  });
});

describe('normalizeOrigin', () => {
  it('keeps scheme and host only', () => {
    expect(normalizeOrigin('https://staging.muniramarket.uz/')).toBe(
      'https://staging.muniramarket.uz',
    );
    expect(normalizeOrigin(' http://192.168.1.10:3000/uz?x=1 ')).toBe('http://192.168.1.10:3000');
    expect(normalizeOrigin('HTTPS://MuniraMarket.UZ')).toBe('https://muniramarket.uz');
  });

  it('falls back to production for anything that is not an http(s) origin', () => {
    expect(normalizeOrigin(undefined)).toBe(DEFAULT_API_ORIGIN);
    expect(normalizeOrigin('')).toBe(DEFAULT_API_ORIGIN);
    expect(normalizeOrigin('muniramarket.uz')).toBe(DEFAULT_API_ORIGIN);
    expect(normalizeOrigin('ftp://muniramarket.uz')).toBe(DEFAULT_API_ORIGIN);
    expect(normalizeOrigin('https://user@evil.example')).toBe(DEFAULT_API_ORIGIN);
  });
});

describe('isSameOrigin', () => {
  it('compares scheme, host and port', () => {
    expect(isSameOrigin('https://shop.test/uz/app/address', 'https://shop.test')).toBe(true);
    expect(isSameOrigin('https://shop.test.evil.uz/', 'https://shop.test')).toBe(false);
    expect(isSameOrigin('http://shop.test/', 'https://shop.test')).toBe(false);
    expect(isSameOrigin('about:blank', 'https://shop.test')).toBe(false);
  });
});

describe('smallPhotoUrl', () => {
  it('picks the small copy of our own pictures only', () => {
    expect(smallPhotoUrl('https://img.example.uz/categories/sut-m1.webp')).toBe(
      'https://img.example.uz/categories/sut-m1-400.webp',
    );
    expect(smallPhotoUrl('https://img.example.uz/categories/sut-m1-400.webp')).toBe(
      'https://img.example.uz/categories/sut-m1-400.webp',
    );
    expect(smallPhotoUrl('https://cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png');
  });
});
