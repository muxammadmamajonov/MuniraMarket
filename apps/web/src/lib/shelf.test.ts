import { describe, expect, it } from 'vitest';
import { makeProduct } from './cart/test-fixtures';
import { isIllustrative, pickShelf } from './shelf';

const OWN = '/products/yp-0b0e6a52-4c9e-4b1c-9d57-1f5f1d0a2c11.webp';

describe('isIllustrative', () => {
  it('is true only for our pictures of a kind of product', () => {
    expect(isIllustrative('/products/shampun.webp')).toBe(true);
    expect(isIllustrative('/categories/sut.webp')).toBe(true);
    expect(isIllustrative(OWN)).toBe(false);
    // Photos of the product itself, on the image host: a packshot and a manufacturer photo.
    expect(
      isIllustrative(
        'https://img.muniramarket.uz/products/yp-0b0e6a52-4c9e-4b1c-9d57-1f5f1d0a2c11.webp',
      ),
    ).toBe(false);
    expect(
      isIllustrative(
        'https://img.muniramarket.uz/products/m-00ad6aad-6758-49d0-97f6-177602cfe48c.webp',
      ),
    ).toBe(false);
    // A drawing whose name merely starts with "m" is still a drawing.
    expect(isIllustrative('/products/makaron-ill.webp')).toBe(true);
    expect(isIllustrative('https://cdn.example/olma.jpg')).toBe(false);
    expect(isIllustrative(null)).toBe(false);
  });
});

describe('pickShelf', () => {
  const product = (id: string, image_url: string | null) => makeProduct({ id, image_url });

  it('puts real photos first, then one of each picture, then the rest', () => {
    const shelf = pickShelf(
      [
        product('none', null),
        product('shampoo-1', '/products/shampun.webp'),
        product('shampoo-2', '/products/shampun.webp'),
        product('soap', '/products/sovun.webp'),
        product('real', OWN),
      ],
      4,
    );
    expect(shelf.map(({ id }) => id)).toEqual(['real', 'shampoo-1', 'soap', 'none']);
  });

  it('keeps the given order inside a group and copes with a short list', () => {
    const list = [product('a', null), product('b', null)];
    expect(pickShelf(list, 12).map(({ id }) => id)).toEqual(['a', 'b']);
  });
});
