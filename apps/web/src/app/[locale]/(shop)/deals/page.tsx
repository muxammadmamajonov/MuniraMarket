import { isLocale } from '@muniramarket/contracts';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CartBar } from '@/components/cart-bar';
import { CatalogToolbar } from '@/components/catalog-toolbar';
import { EmptyPanel } from '@/components/empty-panel';
import { TagIcon } from '@/components/icons';
import { PageContainer } from '@/components/page-container';
import { Pagination } from '@/components/pagination';
import { ProductGrid } from '@/components/product-grid';
import { ScrollTopButton } from '@/components/scroll-top-button';
import { SessionNotice } from '@/components/session-notice';
import { SiteHeader } from '@/components/site-header';
import { LINK_BUTTON_PRIMARY } from '@/components/ui-classes';
import { getDictionary } from '@/i18n';
import { fetchProducts } from '@/lib/api/server';
import { isPastLastPage, listingHref, parseInStock, parsePage, parseSort } from '@/lib/catalog';
import { titledMetadata } from '@/lib/page-metadata';

// Not indexed: the list changes with every price change and is often empty.
export const generateMetadata = titledMetadata('deals');

/**
 * Every product with a real discount (an old price above today's, set in admin), with the same
 * sort, "in stock" switch and pages as a category. Without discounts it says so and leads back
 * to the catalog; nothing is invented to fill it.
 */
export default async function DealsPage({ params, searchParams }: PageProps<'/[locale]/deals'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const query = await searchParams;
  const dict = getDictionary(locale);
  const t = dict.home.deals;
  const sort = parseSort(query['sort']);
  const page = parsePage(query['page']);
  const inStock = parseInStock(query['stock']);

  const products = await fetchProducts({ onSale: true, sort, page, inStock });
  const base = `/${locale}/deals`;
  const hrefFor = (nextPage: number) => listingHref(base, { sort, inStock, page: nextPage });
  if (isPastLastPage(page, products.total_pages)) redirect(hrefFor(products.total_pages));

  return (
    <>
      <SiteHeader
        locale={locale}
        dict={dict}
        title={dict.pageTitles.deals}
        parentHref={`/${locale}`}
        wide
      />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        <PageContainer wide className="flex flex-col gap-4 py-4">
          <CatalogToolbar total={products.total} sort={sort} inStock={inStock} basePath={base} />

          {products.items.length === 0 ? (
            <EmptyPanel
              icon={<TagIcon width={28} height={28} />}
              title={inStock ? dict.catalog.noneInStock : t.emptyTitle}
              {...(inStock ? {} : { description: t.emptyHint })}
              action={
                inStock ? (
                  <Link
                    href={listingHref(base, { sort, inStock: false })}
                    className={LINK_BUTTON_PRIMARY}
                  >
                    {dict.catalog.clearFilter}
                  </Link>
                ) : (
                  <Link href={`/${locale}/catalog`} className={LINK_BUTTON_PRIMARY}>
                    {dict.pageTitles.catalog}
                  </Link>
                )
              }
            />
          ) : (
            <>
              <ProductGrid products={products.items} label={t.title} />
              {/* After the goods: arriving late it must not push them down. */}
              <SessionNotice />
            </>
          )}

          <Pagination
            page={products.page}
            totalPages={products.total_pages}
            hrefFor={hrefFor}
            dict={dict}
          />
          <CartBar />
          <ScrollTopButton />
        </PageContainer>
      </main>
    </>
  );
}
