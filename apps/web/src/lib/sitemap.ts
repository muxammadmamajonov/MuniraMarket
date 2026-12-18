import { SUPPORTED_LOCALES, type CategoryNode } from '@muniramarket/contracts';
import { fetchCategories, fetchProducts } from '@/lib/api/server';
import { localePath, siteOrigin } from '@/lib/site';

/** The Core API's largest catalog page (`CATALOG_MAX_PAGE_SIZE`). */
const PAGE_SIZE = 48;
/**
 * Catalog pages per product file. One Worker invocation may make 50 subrequests on the Free plan
 * (a single sitemap of 2,700 products needed 57 and failed), so each file stays far below that.
 */
const PAGES_PER_FILE = 10;
const PRODUCTS_PER_FILE = PAGE_SIZE * PAGES_PER_FILE;

/** The file with everything that is not a product; product files are numbered from 1. */
const PAGES_FILE = 'pages';

export interface SitemapEntry {
  url: string;
  /** Every language's address of the same page, by locale (`hreflang`). */
  languages: Record<string, string>;
}

/**
 * The ids of the files, served as `/sitemaps/sitemap/<id>.xml` and listed by the index at
 * `/sitemap.xml` (the address robots.txt and the search consoles know). Read per request: these
 * are route handlers, not Next's `sitemap.ts` convention, whose `generateSitemaps` runs at build
 * time, where the Core API cannot be called.
 */
export async function sitemapFiles(): Promise<string[]> {
  const { total } = await fetchProducts({ page: 1, pageSize: 1 });
  const files = Math.ceil(total / PRODUCTS_PER_FILE);
  return [PAGES_FILE, ...Array.from({ length: files }, (_, i) => String(i + 1))];
}

/** Whether `id` can name a file: `pages` or a positive whole number. */
export function isSitemapFile(id: string): boolean {
  return id === PAGES_FILE || /^[1-9]\d{0,4}$/.test(id);
}

function categorySlugs(nodes: readonly CategoryNode[]): string[] {
  return nodes.flatMap((node) => [node.slug, ...categorySlugs(node.children)]);
}

async function productSlugs(file: number): Promise<string[]> {
  const slugs: string[] = [];
  const first = (file - 1) * PAGES_PER_FILE + 1;
  for (let page = first; page < first + PAGES_PER_FILE; page += 1) {
    const result = await fetchProducts({ page, pageSize: PAGE_SIZE });
    for (const item of result.items) slugs.push(item.slug);
    if (page * PAGE_SIZE >= result.total) break;
  }
  return slugs;
}

async function paths(id: string): Promise<string[]> {
  if (id !== PAGES_FILE) {
    return (await productSlugs(Number(id))).map((slug) => `/p/${encodeURIComponent(slug)}`);
  }
  const categories = categorySlugs(await fetchCategories());
  return ['/', '/catalog', '/help', ...categories.map((slug) => `/c/${encodeURIComponent(slug)}`)];
}

/**
 * Every public, indexable page of one file in every language: home, catalog, help, each category
 * and each product, each listing its `hreflang` alternates. Private pages (cart, orders, profile,
 * search, sign-in) are left out, as in robots.ts.
 */
export async function sitemapEntries(id: string): Promise<SitemapEntry[]> {
  const origin = siteOrigin();
  return (await paths(id)).flatMap((path) => {
    const languages = Object.fromEntries(
      SUPPORTED_LOCALES.map((l) => [l, `${origin}${localePath(l, path)}`]),
    );
    return SUPPORTED_LOCALES.map((locale) => ({ url: languages[locale] ?? '', languages }));
  });
}

const escapeXml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function xmlResponse(body: string): Response {
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${body}`, {
    headers: {
      'content-type': 'application/xml',
      'cache-control': 'public, max-age=0, must-revalidate',
    },
  });
}

/** A `<urlset>` with `xhtml:link` alternates, as Next's own sitemap convention writes it. */
export function urlsetXml(entries: readonly SitemapEntry[]): string {
  const urls = entries.map((entry) => {
    const links = Object.entries(entry.languages).map(
      ([lang, href]) =>
        `<xhtml:link rel="alternate" hreflang="${escapeXml(lang)}" href="${escapeXml(href)}" />`,
    );
    return `<url>\n<loc>${escapeXml(entry.url)}</loc>\n${links.join('\n')}\n</url>`;
  });
  return (
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" ` +
    `xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`
  );
}

/** The sitemap index listing every file. */
export function indexXml(origin: string, ids: readonly string[]): string {
  const files = ids.map(
    (id) => `<sitemap><loc>${escapeXml(`${origin}/sitemaps/sitemap/${id}.xml`)}</loc></sitemap>`,
  );
  return `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files.join('\n')}\n</sitemapindex>\n`;
}
