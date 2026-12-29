import { isLocale, type Locale } from '@muniramarket/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CartBar } from '@/components/cart-bar';
import { CatalogToolbar } from '@/components/catalog-toolbar';
import { CategoryChips } from '@/components/category-chips';
import { CategoryRail } from '@/components/category-rail';
import { EmptyPanel } from '@/components/empty-panel';
import { BasketIcon } from '@/components/icons';
import { PageContainer } from '@/components/page-container';
import { Pagination } from '@/components/pagination';
import { ProductGrid } from '@/components/product-grid';
import { SessionNotice } from '@/components/session-notice';
import { SiteHeader } from '@/components/site-header';
import { LINK_BUTTON_PRIMARY } from '@/components/ui-classes';
import { getDictionary } from '@/i18n';
import { ApiRequestError } from '@/lib/api/errors';
import { fetchCategories, fetchProducts } from '@/lib/api/server';
import {
  findCategoryPath,
  isPastLastPage,
  listingHref,
  localizedName,
  parseInStock,
  parsePage,
  parseSort,
} from '@/lib/catalog';
import { formatMessage } from '@/i18n/format';
import { pageBody } from '@/lib/page-body';
import { pageTitle, shareCard } from '@/lib/page-metadata';
import { pageAlternates } from '@/lib/site';
import { JsonLd, breadcrumbs } from '@/lib/structured-data';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/c/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  try {
    const category = findCategoryPath(await fetchCategories(), slug)?.at(-1);
    if (category === undefined) return {};
    const dict = getDictionary(locale);
    const name = localizedName(category, locale);
    const title = pageTitle(dict, name);
    const description = formatMessage(dict.meta.categoryDescription, { name });
    return {
      title,
      description,
      openGraph: shareCard(locale, {
        title,
        description,
        ...(category.image_url === null ? {} : { image: { url: category.image_url, alt: name } }),
      }),
      // Sort, filter and page variations all point at the plain category URL.
      alternates: pageAlternates(locale, `/c/${encodeURIComponent(slug)}`),
    };
  } catch {
    // A failing API must not break metadata; the page itself reports the error.
    return {};
  }
}

export default async function CategoryPage({
  params,
  searchParams,
}: PageProps<'/[locale]/c/[slug]'>) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const query = await searchParams;
  return pageBody(() => categoryBody(locale, slug, query));
}

async function categoryBody(
  locale: Locale,
  slug: string,
  query: Awaited<PageProps<'/[locale]/c/[slug]'>['searchParams']>,
) {
  const dict = getDictionary(locale);
  const sort = parseSort(query['sort']);
  const page = parsePage(query['page']);
  const inStock = parseInStock(query['stock']);

  // In parallel, not one after the other: the products call itself answers 404
  // `category_not_found` for an unknown slug.
  const [tree, productsResult] = await Promise.all([
    fetchCategories(),
    fetchProducts({ category: slug, sort, page, inStock }).then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    ),
  ]);
  const path = findCategoryPath(tree, slug);
  const category = path?.at(-1);
  if (path === null || category === undefined) notFound();

  if (!productsResult.ok) {
    const { error } = productsResult;
    if (error instanceof ApiRequestError && error.code === 'category_not_found') notFound();
    throw error;
  }
  const products = productsResult.value;
  const parent = path.length > 1 ? path.at(-2) : undefined;
  const chips = category.children.length > 0 ? category.children : (parent?.children ?? []);

  const base = `/${locale}/c/${encodeURIComponent(slug)}`;
  const hrefFor = (nextPage: number) => listingHref(base, { sort, inStock, page: nextPage });
  if (isPastLastPage(page, products.total_pages)) redirect(hrefFor(products.total_pages));

  const name = localizedName(category, locale);
  // Telegram's BackButton without history: up one level (sub-category -> category -> catalog).
  const parentHref =
    parent === undefined ? `/${locale}/catalog` : `/${locale}/c/${encodeURIComponent(parent.slug)}`;

  return (
    <>
      <JsonLd
        data={breadcrumbs(locale, [
          [dict.pageTitles.catalog, '/catalog'],
          ...path.map(
            (node) => [localizedName(node, locale), `/c/${encodeURIComponent(node.slug)}`] as const,
          ),
        ])}
      />
      <SiteHeader locale={locale} dict={dict} title={name} parentHref={parentHref} wide />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        <PageContainer wide className="flex flex-col gap-4 py-4">
          {/* Other top-level categories stay one tap away; the current branch is highlighted. */}
          <CategoryRail
            categories={tree}
            locale={locale}
            label={dict.home.categoriesHeading}
            activeSlug={path[0]?.slug}
          />
          {/* Sub-categories; on a leaf category, its siblings with the current one marked, so
            "Fruit" and "Vegetables" stay one tap apart. */}
          <CategoryChips
            categories={chips}
            locale={locale}
            label={`${dict.catalog.subcategories}: ${localizedName(category.children.length > 0 ? category : (parent ?? category), locale)}`}
            activeSlug={slug}
          />

          <CatalogToolbar total={products.total} sort={sort} inStock={inStock} basePath={base} />

          {products.items.length === 0 ? (
            <EmptyPanel
              icon={<BasketIcon width={28} height={28} />}
              title={inStock ? dict.catalog.noneInStock : dict.catalog.emptyCategory}
              action={
                inStock ? (
                  <Link
                    href={listingHref(base, { sort, inStock: false })}
                    className={LINK_BUTTON_PRIMARY}
                  >
                    {dict.catalog.clearFilter}
                  </Link>
                ) : (
                  <Link href={`/${locale}`} className={LINK_BUTTON_PRIMARY}>
                    {dict.errors.backHome}
                  </Link>
                )
              }
            />
          ) : (
            <>
              <ProductGrid products={products.items} label={name} />
              {/* After the goods: arriving late it must not push them down. */}
              <SessionNotice />
            </>
          )}

          <Pagination
            page={products.page}
            totalPages={products.total_pages}
            hrefFor={(nextPage) => hrefFor(nextPage)}
            dict={dict}
          />
          <CartBar />
        </PageContainer>
      </main>
    </>
  );
}
