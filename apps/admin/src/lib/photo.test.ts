import { describe, expect, it } from 'vitest';
import { PHOTO_ORIGIN } from './config';
import { isCutout, photoSrc } from './photo';

describe('photoSrc', () => {
  it('keeps the drawings (bare path or storefront URL) on this origin, 400px in lists', () => {
    expect(photoSrc('/products/anor.webp')).toBe('/products/anor-400.webp');
    expect(photoSrc('https://muniramarket.uz/categories/non.webp')).toBe(
      '/categories/non-400.webp',
    );
    expect(photoSrc('/products/anor-400.webp')).toBe('/products/anor-400.webp');
    expect(photoSrc('/products/anor.webp', 'full')).toBe('/products/anor.webp');
  });

  it('loads photos of the image host from their own URL, 400px in lists', () => {
    const photo = `${PHOTO_ORIGIN}/products/m-0a-b.webp`;
    expect(photoSrc(photo)).toBe(`${PHOTO_ORIGIN}/products/m-0a-b-400.webp`);
    expect(photoSrc(photo, 'full')).toBe(photo);
    expect(isCutout(photo)).toBe(true);
  });

  it('loads any other file of the image host as it is: it has one size and its own background', () => {
    const upload = `${PHOTO_ORIGIN}/products/3b2e6d4f/0a1b2c.jpg`;
    expect(photoSrc(upload)).toBe(upload);
    expect(isCutout(upload)).toBe(false);
  });

  it('never hands out anything else (the CSP would block it)', () => {
    for (const src of [
      null,
      undefined,
      '',
      'https://cdn.example.com/apple.jpg',
      '/products/../secret.webp',
      '/products/Anor.webp',
      '/uploads/anor.webp',
      'http://muniramarket.uz/products/anor.webp',
      // Look-alikes of the image host.
      'http://img.muniramarket.uz/uploads/a.jpg',
      'https://img.muniramarket.uz.evil.example/a.jpg',
      'https://img.muniramarket.uz@evil.example/a.jpg',
      'https://img.muniramarket.uz:8443/a.jpg',
      'https://evil.example/?https://img.muniramarket.uz/a.jpg',
    ]) {
      expect(photoSrc(src)).toBeNull();
    }
  });
});
