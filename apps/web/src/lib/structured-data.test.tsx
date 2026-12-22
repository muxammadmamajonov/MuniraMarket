import type { ProductDetail } from '@muniramarket/contracts';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeProduct } from '@/lib/cart/test-fixtures';
import { JsonLd, breadcrumbs, productData } from './structured-data';

const product = (overrides: Partial<ProductDetail> = {}): ProductDetail => ({
  ...makeProduct(),
  description_uz: null,
  description_ru: null,
  brand: null,
  category: { id: 'c1', slug: 'mevalar', name_uz: 'Mevalar', name_ru: 'Фрукты', name_en: null },
  ...overrides,
});

describe('structured data', () => {
  it('gives the price, stock and link of a product', () => {
    expect(productData(product({ in_stock: false }), 'ru')).toMatchObject({
      '@type': 'Product',
      name: 'Яблоко',
      offers: {
        priceCurrency: 'UZS',
        price: 12_500,
        availability: 'https://schema.org/OutOfStock',
        url: 'https://muniramarket.uz/ru/p/demo-olma',
      },
    });
  });

  it('never offers a drawing as the photo of the product', () => {
    expect(productData(product({ image_url: '/products/olma-ill.webp' }), 'uz')).not.toHaveProperty(
      'image',
    );
    const photo = 'https://img.muniramarket.uz/products/m-0a-b.webp';
    expect(productData(product({ image_url: photo }), 'uz')).toHaveProperty('image', photo);
  });

  it('says that goods sold by weight are priced per kilogram', () => {
    expect(productData(product({ weight_step_g: 500 }), 'uz')).toMatchObject({
      offers: { priceSpecification: { referenceQuantity: { value: 1, unitCode: 'KGM' } } },
    });
  });

  it('numbers the trail and cannot be closed by a product name', () => {
    const data = breadcrumbs('uz', [
      ['Katalog', '/catalog'],
      ['</script><b>', '/c/x'],
    ]);
    expect(data).toMatchObject({
      itemListElement: [{ position: 1 }, { position: 2, item: 'https://muniramarket.uz/uz/c/x' }],
    });
    const { container } = render(<JsonLd data={data} />);
    expect(container.innerHTML).not.toContain('</script><b>');
    expect(JSON.parse(container.querySelector('script')?.textContent ?? '')).toEqual(data);
  });
});
