import { SUPPORTED_LOCALES, type CategoryNode } from '@muniramarket/contracts';
import type { MetadataRoute } from 'next';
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

/**
 * The files, served as `/sitemaps/sitemap/<id>.xml` and listed by the index at `/sitemap.xml`
 * (the address robots.txt and the search consoles know).
 */
export async function generateSitemaps(): Promise<{ id: string }[]> {
  const { total } = await fetchProducts({ page: 1, pageSize: 1 });
  const files = Math.ceil(total / PRODUCTS_PER_FILE);
  return [{ id: PAGES_FILE }, ...Array.from({ length: files }, (_, i) => ({ id: String(i + 1) }))];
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
 * Every public, indexable page in both languages: home, catalog, help, each category and each
 * product, each listing its `hreflang` alternates. Private pages (cart, orders, profile, search,
 * sign-in) are left out, as in robots.ts. The catalog is read from the Core API per request.
 */
export default async function sitemap({
  id,
}: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  return (await paths(await id)).flatMap((path) =>
    SUPPORTED_LOCALES.map((locale) => ({
      url: `${origin}${localePath(locale, path)}`,
      alternates: {
        languages: Object.fromEntries(
          SUPPORTED_LOCALES.map((l) => [l, `${origin}${localePath(l, path)}`]),
        ),
      },
    })),
  );
}
