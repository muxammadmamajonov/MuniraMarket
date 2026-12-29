import { describe, expect, it } from 'vitest';
import { category, product, subcategory } from '@/test-utils/fixtures';
import {
  buildCreateRequest,
  buildUpdateRequest,
  categoryTree,
  descendantIds,
  emptyProductForm,
  indentedLabel,
  isValidImageUrl,
  productToForm,
  rebaseProductForm,
  validateProductForm,
  withSale,
} from './catalog';
import { slugFromSku } from './slug';

const valid = () => ({
  ...emptyProductForm(),
  sku: 'A-1',
  slug: 'a-1',
  name_uz: 'Olma',
  name_ru: 'Яблоко',
  category_id: 'c',
  price: '1000',
});

describe('categoryTree', () => {
  it('orders depth-first by sort_order then name, and shows orphans as roots', () => {
    const items = [
      subcategory({ sort_order: 2 }),
      category({ sort_order: 1 }),
      subcategory({ id: 'x', slug: 'pears', name_uz: 'Nok', sort_order: 1 }),
      category({ id: 'orphan', parent_id: 'missing', name_uz: 'Yetim', sort_order: 9 }),
    ];
    const rows = categoryTree(items, 'uz').map((row) => [row.category.name_uz, row.depth]);
    expect(rows).toEqual([
      ['Mevalar', 0],
      ['Nok', 1],
      ['Olmalar', 1],
      ['Yetim', 0],
    ]);
  });

  it('survives a cycle and finds descendants', () => {
    const a = category({ id: 'a', parent_id: 'b' });
    const b = category({ id: 'b', parent_id: 'a', slug: 'b' });
    expect(categoryTree([a, b], 'uz').length).toBeLessThanOrEqual(2);
    expect([...descendantIds([category(), subcategory()], category().id)].sort()).toHaveLength(2);
    expect(indentedLabel('X', 2)).toBe('  ↳ X');
  });
});

describe('product form rules', () => {
  it('accepts a valid form and turns empty optionals into null', () => {
    expect(validateProductForm(valid())).toEqual({});
    expect(buildCreateRequest(valid())).toMatchObject({
      old_price_uzs: null,
      stock_quantity: null,
      name_en: null,
      description_uz: null,
      image_url: null,
      price_uzs: 1000,
    });
  });

  it.each([
    [{ price: '1 000.5' }, 'price_uzs'],
    [{ price: '-1' }, 'price_uzs'],
    [{ price: '1000000000001' }, 'price_uzs'],
    [{ old_price: '1000' }, 'old_price_uzs'],
    [{ old_price: '900' }, 'old_price_uzs'],
    [{ stock: '1000001' }, 'stock_quantity'],
    [{ sku: '-bad' }, 'sku'],
    [{ slug: 'Bad_Slug' }, 'slug'],
    [{ name_uz: 'a\nb' }, 'name_uz'],
    [{ name_ru: ' ' }, 'name_ru'],
    [{ name_en: 'a\nb' }, 'name_en'],
    [{ name_en: 'x'.repeat(256) }, 'name_en'],
    [{ image_url: 'http://example.com/a.png' }, 'image_url'],
    [{ category_id: '' }, 'category_id'],
  ])('rejects %j', (patch, field) => {
    expect(validateProductForm({ ...valid(), ...patch })).toHaveProperty(field);
  });

  it('sends only the changed fields on update, including clears', () => {
    const original = product({ old_price_uzs: 40_000, stock_quantity: 25 });
    const values = { ...productToForm(original), price: '31000', old_price: '', stock: '25' };
    expect(buildUpdateRequest(values, original)).toEqual({ price_uzs: 31000, old_price_uzs: null });
    expect(buildUpdateRequest(productToForm(original), original)).toEqual({});
  });

  it('turns kilograms into grams when a product goes on sale by weight, and back', () => {
    const rice = product({ unit: 'kg', stock_quantity: 11, safety_stock: 1 });
    const byWeight = withSale(productToForm(rice), { weight_step: '500' });
    expect([byWeight.stock, byWeight.safety]).toEqual(['11000', '1000']);
    expect(buildUpdateRequest(byWeight, rice)).toEqual({
      weight_step_g: 500,
      stock_quantity: 11_000,
      safety_stock: 1000,
    });
    // Another step changes nothing else; another unit ends the sale by weight.
    expect(withSale(byWeight, { weight_step: '100' }).stock).toBe('11000');
    expect(withSale(byWeight, { unit: 'piece' })).toMatchObject({ weight_step: '', stock: '11' });
  });

  it('turns every weight into grams, so one above the limit is refused instead of read as grams', () => {
    const sugar = product({ unit: 'kg', stock_quantity: 1500 });
    const byWeight = withSale(productToForm(sugar), { weight_step: '100' });
    expect(byWeight.stock).toBe('1500000');
    expect(validateProductForm(byWeight, sugar)).toEqual({ stock_quantity: 'invalid' });
    expect(withSale(byWeight, { weight_step: '' }).stock).toBe('1500');
  });

  it('never sends or checks the price and stock of goods the till manages', () => {
    const managed = product({ managed_by_pos: true, sku: 'Молоко 1л', stock_quantity: 2_000_000 });
    const values = { ...productToForm(managed), price: '1', stock: '1', name_uz: 'Sut' };
    // The till's own SKU breaks the rule for new ones; it is fine while nobody changes it.
    expect(validateProductForm(values, managed)).toEqual({});
    expect(validateProductForm({ ...values, sku: 'Молоко 2л' }, managed)).toEqual({
      sku: 'invalid',
    });
    expect(buildUpdateRequest(values, managed)).toEqual({ name_uz: 'Sut' });
    // The step may still change: the API converts the stock, the admin's own reserve is sent.
    expect(
      buildUpdateRequest(withSale(productToForm(managed), { weight_step: '100' }), managed),
    ).toEqual({ weight_step_g: 100 });
  });

  it('carries typed changes over to a newer version of the product', () => {
    const before = product({ stock_quantity: 25, name_uz: 'Olma', price_uzs: 30_000 });
    const mine = { ...productToForm(before), price: '31000', name_uz: 'Qizil olma' };
    const fresh = product({ stock_quantity: 20, name_uz: 'Olma', price_uzs: 30_000 });
    expect(rebaseProductForm(mine, before, fresh)).toEqual({
      values: { ...productToForm(fresh), price: '31000', name_uz: 'Qizil olma' },
      overlapping: [],
    });
    // Both changed the price to something else; the name was changed to the same thing.
    const theirs = product({ price_uzs: 29_000, name_uz: 'Qizil olma' });
    const rebased = rebaseProductForm(mine, before, theirs);
    expect(rebased.overlapping).toEqual(['price_uzs']);
    expect(rebased.values.price).toBe('31000');
  });

  it('compares stock in one measure when somebody else switched the product to weight', () => {
    const before = product({ stock_quantity: 11, safety_stock: 0 });
    const mine = { ...productToForm(before), safety: '2' };
    const fresh = product({ stock_quantity: 11_000, weight_step_g: 100 });
    expect(rebaseProductForm(mine, before, fresh)).toEqual({
      values: { ...productToForm(fresh), safety: '2000' },
      overlapping: [],
    });
  });

  it('drops a typed price when the product meanwhile became managed by the till', () => {
    const before = product();
    const mine = { ...productToForm(before), price: '1', stock: '1' };
    const fresh = product({ managed_by_pos: true, price_uzs: 28_000 });
    expect(rebaseProductForm(mine, before, fresh)).toEqual({
      values: productToForm(fresh),
      overlapping: [],
    });
  });

  it('sets and clears the English name', () => {
    const unnamed = product();
    expect(
      buildUpdateRequest({ ...productToForm(unnamed), name_en: ' Gala apple ' }, unnamed),
    ).toEqual({ name_en: 'Gala apple' });
    const named = product({ name_en: 'Gala apple' });
    expect(productToForm(named).name_en).toBe('Gala apple');
    expect(buildUpdateRequest({ ...productToForm(named), name_en: ' ' }, named)).toEqual({
      name_en: null,
    });
  });

  it('suggests slugs from SKUs and mirrors the API image rules', () => {
    expect(slugFromSku('MILK_1.5L')).toBe('milk-1-5l');
    expect(slugFromSku(' --A  B-- ')).toBe('a-b');
    expect(slugFromSku('')).toBe('');
    for (const ok of [
      'https://cdn.example.com/a.png',
      'https://example.com:443/x?y=1',
      '/products/banan.webp',
      '/categories/mevalar-sabzavotlar.webp',
    ]) {
      expect(isValidImageUrl(ok)).toBe(true);
    }
    for (const bad of [
      'http://example.com/a.png',
      'https://localhost/a.png',
      'https://127.0.0.1/a.png',
      'https://[::1]/a',
      'https://user:pw@example.com/a',
      'https://example.com:8443/a',
      'https://printer.local/a',
      'https://exa mple.com/a',
      'https://пример.рф/a',
      'https://example/a',
      `https://example.com/${'a'.repeat(2048)}`,
      '/products/banan.png',
      '/products/../admin.webp',
      '//evil.example/products/a.webp',
      '/uploads/a.webp',
      '/products/Banan.webp',
    ]) {
      expect(isValidImageUrl(bad)).toBe(false);
    }
  });
});
