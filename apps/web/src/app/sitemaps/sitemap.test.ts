import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchCategories = vi.fn();
const fetchProducts = vi.fn();
vi.mock('@/lib/api/server', () => ({
  fetchCategories: (...a: unknown[]) => fetchCategories(...a),
  fetchProducts: (...a: unknown[]) => fetchProducts(...a),
}));

import { GET } from '../sitemap.xml/route';
import sitemap, { generateSitemaps } from './sitemap';

const product = (slug: string) => ({ slug });
const file = (id: string) => sitemap({ id: Promise.resolve(id) });

describe('sitemap', () => {
  beforeEach(() => {
    fetchCategories.mockReset();
    fetchProducts.mockReset();
  });

  it('lists the public pages and categories in both languages', async () => {
    fetchCategories.mockResolvedValue([
      { slug: 'dairy', children: [{ slug: 'milk', children: [] }] },
    ]);

    const urls = (await file('pages')).map((e) => e.url);
    for (const path of ['', '/catalog', '/help', '/c/dairy', '/c/milk']) {
      expect(urls).toContain(`https://muniramarket.uz/uz${path}`);
      expect(urls).toContain(`https://muniramarket.uz/ru${path}`);
    }
    expect(urls).toHaveLength(10);
    expect(urls.some((u) => /cart|orders|profile|search|auth/.test(u))).toBe(false);
    expect(fetchProducts).not.toHaveBeenCalled();
  });

  it('lists products with hreflang alternates and escapes the slug', async () => {
    fetchProducts.mockResolvedValue({ items: [product('rice'), product('a b')], total: 2 });

    const entries = await file('1');
    expect(entries).toHaveLength(4);
    expect(entries.find((e) => e.url.endsWith('/uz/p/rice'))?.alternates?.languages).toEqual({
      uz: 'https://muniramarket.uz/uz/p/rice',
      ru: 'https://muniramarket.uz/ru/p/rice',
    });
    expect(entries.map((e) => e.url)).toContain('https://muniramarket.uz/uz/p/a%20b');
  });

  it('covers every catalog page exactly once, at most 10 requests per file', async () => {
    const total = 2715; // 57 catalog pages: more than one Worker invocation may request
    fetchProducts.mockImplementation(({ page }: { page: number }) =>
      Promise.resolve({ items: [product(`page-${String(page)}`)], total }),
    );

    const ids = (await generateSitemaps()).map(({ id }) => id);
    expect(ids).toEqual(['pages', '1', '2', '3', '4', '5', '6']);

    const urls: string[] = [];
    for (const id of ids.slice(1)) {
      fetchProducts.mockClear();
      urls.push(...(await file(id)).map((e) => e.url));
      expect(fetchProducts.mock.calls.length).toBeLessThanOrEqual(10);
    }
    expect(urls).toHaveLength(57 * 2);
    expect(new Set(urls).size).toBe(57 * 2);
  });

  it('serves an index of the files at /sitemap.xml', async () => {
    fetchProducts.mockResolvedValue({ items: [], total: 481 });

    const response = await GET();
    expect(response.headers.get('content-type')).toBe('application/xml');
    const locations = [...(await response.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    expect(locations).toEqual(
      ['pages', '1', '2'].map((id) => `https://muniramarket.uz/sitemaps/sitemap/${id}.xml`),
    );
  });
});
