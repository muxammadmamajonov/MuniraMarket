import { SUPPORTED_LOCALES } from '@muniramarket/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchCategories = vi.fn();
const fetchProducts = vi.fn();
vi.mock('@/lib/api/server', () => ({
  fetchCategories: (...a: unknown[]) => fetchCategories(...a),
  fetchProducts: (...a: unknown[]) => fetchProducts(...a),
}));

import { GET as index } from '../app/sitemap.xml/route';
import { GET as file } from '../app/sitemaps/sitemap/[file]/route';
import { sitemapEntries, sitemapFiles } from './sitemap';

const product = (slug: string) => ({ slug });
const LOCALES = SUPPORTED_LOCALES.length;
const locs = (xml: string) => [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
const serve = (name: string) =>
  file(new Request(`https://muniramarket.uz/sitemaps/sitemap/${name}`), {
    params: Promise.resolve({ file: name }),
  });

describe('sitemap', () => {
  beforeEach(() => {
    fetchCategories.mockReset();
    fetchProducts.mockReset();
  });

  it('lists the public pages and categories in every language', async () => {
    fetchCategories.mockResolvedValue([
      { slug: 'dairy', children: [{ slug: 'milk', children: [] }] },
    ]);

    const urls = (await sitemapEntries('pages')).map((e) => e.url);
    for (const path of ['', '/catalog', '/help', '/c/dairy', '/c/milk']) {
      for (const locale of SUPPORTED_LOCALES) {
        expect(urls).toContain(`https://muniramarket.uz/${locale}${path}`);
      }
    }
    expect(urls).toHaveLength(5 * LOCALES);
    expect(urls.some((u) => /cart|orders|profile|search|auth/.test(u))).toBe(false);
    expect(fetchProducts).not.toHaveBeenCalled();
  });

  it('serves products as XML with hreflang alternates and escapes the slug', async () => {
    fetchProducts.mockResolvedValue({ items: [product('rice'), product('a b')], total: 2 });

    const response = await serve('1.xml');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/xml');
    const xml = await response.text();
    expect(locs(xml)).toHaveLength(2 * LOCALES);
    expect(locs(xml)).toContain('https://muniramarket.uz/uz/p/a%20b');
    for (const locale of SUPPORTED_LOCALES) {
      expect(xml).toContain(
        `<xhtml:link rel="alternate" hreflang="${locale}" href="https://muniramarket.uz/${locale}/p/rice" />`,
      );
    }
  });

  it('answers 404 for a file that is not there', async () => {
    fetchProducts.mockResolvedValue({ items: [], total: 0 });
    for (const name of ['0.xml', 'x.xml', '../pages.xml', '7.xml']) {
      expect((await serve(name)).status, name).toBe(404);
    }
  });

  it('covers every catalog page exactly once, at most 10 requests per file', async () => {
    const total = 2715; // 57 catalog pages: more than one Worker invocation may request
    fetchProducts.mockImplementation(({ page }: { page: number }) =>
      Promise.resolve({ items: [product(`page-${String(page)}`)], total }),
    );

    const ids = await sitemapFiles();
    expect(ids).toEqual(['pages', '1', '2', '3', '4', '5', '6']);

    const urls: string[] = [];
    for (const id of ids.slice(1)) {
      fetchProducts.mockClear();
      urls.push(...(await sitemapEntries(id)).map((e) => e.url));
      expect(fetchProducts.mock.calls.length).toBeLessThanOrEqual(10);
    }
    expect(urls).toHaveLength(57 * LOCALES);
    expect(new Set(urls).size).toBe(57 * LOCALES);
  });

  it('serves an index of the files at /sitemap.xml', async () => {
    fetchProducts.mockResolvedValue({ items: [], total: 481 });

    const response = await index();
    expect(response.headers.get('content-type')).toBe('application/xml');
    expect(locs(await response.text())).toEqual(
      ['pages', '1', '2'].map((id) => `https://muniramarket.uz/sitemaps/sitemap/${id}.xml`),
    );
  });
});
