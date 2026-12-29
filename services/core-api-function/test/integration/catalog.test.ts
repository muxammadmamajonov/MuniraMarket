/** Public catalog over HTTP against the Alembic schema (port of test_catalog_{api,integration}.py). */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createTestApp,
  call,
  hasDatabase,
  resetDatabase,
  testDatabase,
} from '../helpers/harness.ts';
import { addCategory, addProduct, errorOf } from './catalog.seed.ts';
import type { Database } from '../../src/db.ts';

const CACHE = 'public, max-age=60';

describe.skipIf(!hasDatabase)('catalog', () => {
  const db = testDatabase() as Database;
  const app = createTestApp({ db });
  const get = (path: string) => call(app, 'GET', path, { entrance: 'public' });

  beforeEach(async () => {
    await resetDatabase(db);
  });

  it('returns the category tree ordered at every level; inactive hides its subtree', async () => {
    const b = await addCategory(db, 'b', { sortOrder: 2 });
    const a = await addCategory(db, 'a', { sortOrder: 1 });
    await addCategory(db, 'a-2', { parentId: a, sortOrder: 2 });
    await addCategory(db, 'a-1', { parentId: a, sortOrder: 1 });
    const hidden = await addCategory(db, 'hidden', { parentId: b, isActive: false });
    await addCategory(db, 'under-hidden', { parentId: hidden });

    const response = await get('/api/v1/categories');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe(CACHE);
    const body = (await response.json()) as {
      items: { slug: string; children: { slug: string }[] }[];
    };
    expect(body.items.map((n) => n.slug)).toEqual(['a', 'b']);
    expect(body.items[0]!.children.map((n) => n.slug)).toEqual(['a-1', 'a-2']);
    expect(body.items[1]!.children).toEqual([]);
    expect(Object.keys(body.items[0]!)).toEqual([
      'id',
      'slug',
      'name_uz',
      'name_ru',
      'name_en',
      'image_url',
      'sort_order',
      'children',
    ]);
  });

  it('lists only active products in visible categories, with the reference page shape', async () => {
    const root = await addCategory(db, 'root');
    const child = await addCategory(db, 'child', { parentId: root });
    const off = await addCategory(db, 'off', { isActive: false });
    const visible = await addProduct(db, child, 'visible', { price: 12_500, stock: null });
    await addProduct(db, child, 'inactive', { isActive: false });
    await addProduct(db, off, 'in-hidden');

    const response = await get('/api/v1/products');
    expect(response.headers.get('cache-control')).toBe(CACHE);
    const body = (await response.json()) as { items: object[] };
    expect(body).toEqual({
      items: [
        {
          id: visible,
          slug: 'visible',
          sku: expect.any(String),
          name_uz: 'Demo visible',
          name_ru: 'Демо visible',
          name_en: null,
          unit: 'piece',
          weight_step_g: null,
          price_uzs: 12_500,
          old_price_uzs: null,
          stock_quantity: null,
          in_stock: true,
          low_stock: false,
          image_url: null,
          category_id: child,
        },
      ],
      page: 1,
      page_size: 24,
      total: 1,
      total_pages: 1,
    });
    expect(Object.keys(body.items[0]!)).toEqual([
      'id',
      'slug',
      'sku',
      'name_uz',
      'name_ru',
      'name_en',
      'unit',
      'weight_step_g',
      'price_uzs',
      'old_price_uzs',
      'stock_quantity',
      'in_stock',
      'low_stock',
      'image_url',
      'category_id',
    ]);
  });

  it('searches names and SKU case-insensitively, trimmed, with wildcards matched literally', async () => {
    const cat = await addCategory(db, 'cat');
    await addProduct(db, cat, 'milk', {
      nameUz: 'Sut Lactel',
      nameRu: 'Молоко Лактель',
      nameEn: 'Whole milk',
      sku: 'MLK-001',
    });
    await addProduct(db, cat, 'pct', { nameUz: 'Chegirma 50% off', sku: 'PCT-1' });
    await addProduct(db, cat, 'under', { nameUz: 'a_b mahsulot', sku: 'UND-1' });
    await addProduct(db, cat, 'slash', { nameUz: 'back\\slash', sku: 'BSL-1' });
    await addProduct(db, cat, 'plain', { nameUz: 'axb 50 off', sku: 'PLN-1' });
    const slugs = async (q: string) =>
      (
        (await (await get(`/api/v1/products?q=${encodeURIComponent(q)}&sort=name`)).json()) as {
          items: { slug: string }[];
        }
      ).items.map((i) => i.slug);

    expect(await slugs('  SUT ')).toEqual(['milk']);
    expect(await slugs('молоко')).toEqual(['milk']);
    expect(await slugs(' WHOLE m')).toEqual(['milk']);
    expect(await slugs('mlk-0')).toEqual(['milk']);
    expect(await slugs('50%')).toEqual(['pct']);
    expect(await slugs('a_b')).toEqual(['under']);
    expect(await slugs('k\\s')).toEqual(['slash']);
    expect(await slugs('zzz')).toEqual([]);
    // Signs alone are looked for as they are.
    expect(await slugs('_ _')).toEqual(['under']);
    expect(await slugs('% %')).toEqual(['pct']);
    expect(await slugs('__')).toEqual([]);
  });

  it('finds names in any word order, without apostrophes and from Cyrillic', async () => {
    const cat = await addCategory(db, 'cat');
    await addProduct(db, cat, 'meat', { nameUz: 'Mol go‘shti, 1 kg', nameRu: 'Говядина, 1 кг' });
    await addProduct(db, cat, 'cookie', { nameUz: 'Pechenye Nutella Biscuits, 166 g' });
    const slugs = async (q: string) => {
      const response = await get(`/api/v1/products?q=${encodeURIComponent(q)}`);
      const body = (await response.json()) as { items?: { slug: string }[] };
      expect(response.status, `${q}: ${JSON.stringify(body)}`).toBe(200);
      return (body.items ?? []).map((i) => i.slug);
    };

    for (const q of ['gosht', "go'sht", 'go`sht mol', 'гўшт', 'говяд 1']) {
      expect(await slugs(q), q).toEqual(['meat']);
    }
    expect(await slugs('nutella pechenye')).toEqual(['cookie']);
    expect(await slugs('nutella gosht')).toEqual([]);
    expect(await slugs("''")).toEqual([]);
  });

  describe('search words', () => {
    let cat: string;
    const found = async (q: string, extra = '') => {
      const response = await get(`/api/v1/products?q=${encodeURIComponent(q)}${extra}`);
      const body = (await response.json()) as { total: number; items: { slug: string }[] };
      expect(response.status, `${q}: ${JSON.stringify(body)}`).toBe(200);
      return { total: body.total, slugs: body.items.map((item) => item.slug) };
    };
    const slugs = async (q: string, extra = '') => (await found(q, extra)).slugs.sort();

    beforeEach(async () => {
      cat = await addCategory(db, 'cat');
      const goods: [string, string, string, string | null][] = [
        ['cola', 'Coca-Cola, 1,5 l', 'Напиток Coca-Cola, 1,5 л', 'Coca-Cola, 1.5 l'],
        ['cola-small', 'Coca-Cola, 0,5 l', 'Напиток Coca-Cola, 0,5 л', null],
        ['alpen', 'Shokolad Alpen Gold, 85 g', 'Шоколад Alpen Gold, 85 г', 'Chocolate Alpen Gold'],
        ['milka', 'Shokolad Milka, 90 g', 'Шоколад Milka, 90 г', 'Milka chocolate'],
        ['honey', 'Asal, 500 g', 'Мёд, 500 г', 'Honey'],
        ['rice', 'Guruch Lazer, 1500 g', 'Рис Лазер, 1500 г', null],
      ];
      for (const [slug, nameUz, nameRu, nameEn] of goods) {
        await addProduct(db, cat, slug, {
          nameUz,
          nameRu,
          ...(nameEn === null ? {} : { nameEn }),
        });
      }
    });

    it('a word some product has at the start of a word finds only those', async () => {
      expect(await slugs('cola')).toEqual(['cola', 'cola-small']);
      expect(await slugs('kola')).toEqual(['cola', 'cola-small']);
      expect(await slugs('chocolate')).toEqual(['alpen', 'milka']);
    });

    it('a word that is only inside words still finds them', async () => {
      expect(await slugs('okolad')).toEqual(['alpen', 'milka']);
      expect(await slugs('околад milka')).toEqual(['milka']);
    });

    it('decides for each word on its own, and gives way when the words never meet', async () => {
      expect(await slugs('cola 1,5')).toEqual(['cola']);
      expect(await slugs('gold okolad')).toEqual(['alpen']);
      // 'cola' starts a word of the drinks, but only a chocolate has it together with 'milka'.
      expect(await slugs('milka cola')).toEqual(['milka']);
      expect(await slugs('milka guruch')).toEqual([]);
    });

    it('reads sizes and ё the way people type them', async () => {
      expect(await slugs('0.5')).toEqual(['cola-small']);
      expect(await slugs('cola 1.5l')).toEqual(['cola']);
      expect(await slugs('cola 1,5л')).toEqual(['cola']);
      expect(await slugs('500g')).toEqual(['honey']);
      expect(await slugs('мед')).toEqual(['honey']);
      expect(await slugs('МЁД')).toEqual(['honey']);
      expect(await slugs('coca - cola, 0,5 l')).toEqual(['cola-small']);
    });

    it('counts what it lists, on every page and in every order', async () => {
      const seen: string[] = [];
      for (const page of [1, 2, 3]) {
        const result = await found('shokolad', `&page_size=1&page=${String(page)}`);
        expect(result.total).toBe(2);
        seen.push(...result.slugs);
      }
      expect(seen.sort()).toEqual(['alpen', 'milka']);
      expect((await found('cola', '&sort=price_asc')).total).toBe(2);
    });

    it('filters do not bring back what the search left out', async () => {
      const sweets = await addCategory(db, 'sweets');
      await addProduct(db, sweets, 'kinder', { nameUz: 'Kinder', nameEn: 'Kinder chocolate' });
      expect(await slugs('cola', '&category=sweets')).toEqual([]);
      expect(await slugs('chocolate', '&category=sweets')).toEqual(['kinder']);
    });
  });

  it('filters by category including active descendants; unknown or hidden is 404', async () => {
    const root = await addCategory(db, 'root');
    const child = await addCategory(db, 'child', { parentId: root });
    const grandchild = await addCategory(db, 'grandchild', { parentId: child });
    const hidden = await addCategory(db, 'hidden', { parentId: root, isActive: false });
    const other = await addCategory(db, 'other');
    await addProduct(db, root, 'p-root');
    await addProduct(db, grandchild, 'p-grand');
    await addProduct(db, hidden, 'p-hidden');
    await addProduct(db, other, 'p-other');

    const body = (await (await get('/api/v1/products?category=root&sort=name')).json()) as {
      items: { slug: string }[];
    };
    expect(body.items.map((i) => i.slug)).toEqual(['p-grand', 'p-root']);

    for (const slug of ['nope', 'hidden']) {
      const response = await get(`/api/v1/products?category=${slug}`);
      await errorOf(response, 404, 'category_not_found');
      expect(response.headers.get('cache-control')).not.toBe(CACHE);
    }
  });

  it('paginates with stable ordering and every sort', async () => {
    const cat = await addCategory(db, 'cat');
    for (let i = 0; i < 5; i += 1) {
      await addProduct(db, cat, `p${i}`, {
        price: 1000 * ((i % 3) + 1),
        nameUz: `N${4 - i}`,
        createdAt: `2026-10-0${i + 1}T00:00:00Z`,
      });
    }
    const page = async (query: string) =>
      (await (await get(`/api/v1/products?${query}`)).json()) as {
        items: { slug: string; price_uzs: number }[];
        total: number;
        total_pages: number;
      };
    const first = await page('page_size=2');
    expect([first.total, first.total_pages]).toEqual([5, 3]);
    expect(first.items.map((i) => i.slug)).toEqual(['p4', 'p3']);
    expect((await page('page=3&page_size=2')).items.map((i) => i.slug)).toEqual(['p0']);
    expect((await page('page=4&page_size=2')).items).toEqual([]);
    expect((await page('sort=name')).items.map((i) => i.slug)).toEqual([
      'p4',
      'p3',
      'p2',
      'p1',
      'p0',
    ]);
    const asc = (await page('sort=price_asc')).items.map((i) => i.price_uzs);
    expect(asc).toEqual([...asc].sort((x, y) => x - y));
    const desc = (await page('sort=price_desc')).items.map((i) => i.price_uzs);
    expect(desc).toEqual([...desc].sort((x, y) => y - x));
  });

  it('flags stock and filters in_stock keeping untracked products', async () => {
    const cat = await addCategory(db, 'cat');
    await addProduct(db, cat, 'tracked', { stock: 3 });
    await addProduct(db, cat, 'untracked', { stock: null });
    await addProduct(db, cat, 'empty', { stock: 0 });
    const all = (await (await get('/api/v1/products?sort=name')).json()) as {
      items: { slug: string; in_stock: boolean }[];
    };
    expect(Object.fromEntries(all.items.map((i) => [i.slug, i.in_stock]))).toEqual({
      empty: false,
      tracked: true,
      untracked: true,
    });
    const filtered = (await (await get('/api/v1/products?in_stock=true&sort=name')).json()) as {
      items: { slug: string }[];
    };
    expect(filtered.items.map((i) => i.slug)).toEqual(['tracked', 'untracked']);
  });

  it('filters on_sale to products with an old price above the current one', async () => {
    const cat = await addCategory(db, 'cat');
    await addProduct(db, cat, 'discounted', { price: 8_000, oldPrice: 10_000 });
    await addProduct(db, cat, 'stale-old-price', { price: 12_000, oldPrice: 10_000 });
    await addProduct(db, cat, 'regular', { price: 9_000 });
    const page = (await (await get('/api/v1/products?on_sale=true&sort=name')).json()) as {
      items: { slug: string; old_price_uzs: number | null }[];
      total: number;
    };
    expect(page.items.map((i) => [i.slug, i.old_price_uzs])).toEqual([['discounted', 10_000]]);
    expect(page.total).toBe(1);
  });

  it('validates query parameters like FastAPI', async () => {
    for (const query of [
      'page=0',
      'page_size=49',
      'q=a',
      'q=%20%20a%20',
      'sort=cheap',
      'in_stock=maybe',
      'on_sale=maybe',
      'page=1000001',
    ]) {
      const error = await errorOf(await get(`/api/v1/products?${query}`), 422, 'validation_error');
      const details = error['details'] as { loc: string[] }[];
      expect(details[0]!.loc[0]).toBe('query');
    }
    expect((await get('/api/v1/products?page_size=48&page=1000000')).status).toBe(200);
  });

  it('returns product detail and 404s for hidden products', async () => {
    const cat = await addCategory(db, 'cat', { nameEn: 'Demo category' });
    const id = await addProduct(db, cat, 'detail', {
      nameEn: 'Demo detail (en)',
      oldPrice: 15_000,
      price: 12_000,
      brand: 'Demo',
      description: 'Tavsif',
      stock: 0,
    });
    const off = await addCategory(db, 'off', { isActive: false });
    await addProduct(db, off, 'hidden');
    await addProduct(db, cat, 'inactive', { isActive: false });

    const response = await get('/api/v1/products/detail');
    expect(response.headers.get('cache-control')).toBe(CACHE);
    const body = (await response.json()) as object;
    expect(body).toMatchObject({
      id,
      name_en: 'Demo detail (en)',
      old_price_uzs: 15_000,
      stock_quantity: 0,
      in_stock: false,
      description_uz: 'Tavsif',
      description_ru: 'Tavsif',
      brand: 'Demo',
    });
    expect(Object.entries((body as { category: object }).category)).toEqual([
      ['id', cat],
      ['slug', 'cat'],
      ['name_uz', 'Demo cat'],
      ['name_ru', 'Демо cat'],
      ['name_en', 'Demo category'],
    ]);
    expect(Object.keys(body).slice(-5)).toEqual([
      'category_id',
      'description_uz',
      'description_ru',
      'brand',
      'category',
    ]);
    for (const slug of ['hidden', 'inactive', 'missing']) {
      await errorOf(await get(`/api/v1/products/${slug}`), 404, 'product_not_found');
    }
  });

  it('needs no session and is rate limited per IP with a no-store 429', async () => {
    for (let i = 0; i < 300; i += 1) {
      const response = await call(app, 'GET', '/api/v1/categories', { ip: '198.51.100.7' });
      expect(response.status).toBe(200);
    }
    const limited = await call(app, 'GET', '/api/v1/products', { ip: '198.51.100.7' });
    await errorOf(limited, 429, 'rate_limited');
    expect(limited.headers.get('cache-control')).toBe('no-store');
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
  });

  it('shows the best match of a search first, sold-out goods after the ones on sale', async () => {
    const category = await addCategory(db, 'qidiruv');
    const names: [string, string, number | null][] = [
      ['chips', "Chips Lay's, smetana va piyoz, 70 g", 5],
      ['danone', 'Danone piyozli', 5],
      ['piyoz', 'Piyoz', 0],
      ['kok-piyoz', 'Ko‘k piyoz', 4],
      ['sous', 'Sous Tarpiyoz', 9],
    ];
    for (const [slug, nameUz, stock] of names) {
      await addProduct(db, category, slug, { nameUz, nameRu: slug, stock });
    }
    const slugs = async (query: string) =>
      (
        (await (await call(app, 'GET', `/api/v1/products?category=qidiruv&${query}`)).json()) as {
          items: { slug: string }[];
        }
      ).items.map((item) => item.slug);

    // Whole word, then the start of a word; the shorter name first. Not 'Sous Tarpiyoz': there it
    // is only inside a word.
    expect(await slugs('q=piyoz')).toEqual(['kok-piyoz', 'chips', 'piyoz', 'danone']);
    expect(await slugs('q=arpiyoz')).toEqual(['sous']);
    expect(await slugs(`q=${encodeURIComponent('пиёз')}`)).toEqual(await slugs('q=piyoz'));
    expect(await slugs(`q=${encodeURIComponent('ko’k')}`)).toEqual(['kok-piyoz']);
    expect(await slugs('q=piyoz&sort=relevance')).toEqual(await slugs('q=piyoz'));
    // Without a search: newest first, what is sold out last.
    expect(await slugs('')).toEqual(['sous', 'kok-piyoz', 'danone', 'chips', 'piyoz']);
    expect(await slugs('sort=relevance')).toEqual(await slugs('sort=newest'));
  });
});
