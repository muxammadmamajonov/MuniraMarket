import { isLocale, type CategoryNode } from '@muniramarket/contracts';
import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { Fragment } from 'react';
import { CartBar } from '@/components/cart-bar';
import { CategoryTiles } from '@/components/category-tiles';
import { DeliveryAddressCard } from '@/components/delivery-address-card';
import { DeliveryInfo } from '@/components/delivery-info';
import { EmptyPanel } from '@/components/empty-panel';
import { BasketIcon } from '@/components/icons';
import { PageContainer } from '@/components/page-container';
import { ScrollTopButton } from '@/components/scroll-top-button';
import { ProductShelf } from '@/components/product-shelf';
import { SearchForm } from '@/components/search-form';
import { SessionNotice } from '@/components/session-notice';
import { SiteHeader } from '@/components/site-header';
import { getDictionary } from '@/i18n';
import { fetchCategories, fetchDeals, fetchShelf } from '@/lib/api/server';
import { localizedName } from '@/lib/catalog';
import { shareCard } from '@/lib/page-metadata';
import { pickShelf } from '@/lib/shelf';
import { pageAlternates } from '@/lib/site';

/** How many categories get a shelf on the home page, and how many products each may show. */
const SHELF_COUNT = 8;
const SHELF_SIZE = 8;
/** A shelf with fewer products than this looks broken rather than short. */
const SHELF_MIN = 3;
/** Category tiles on a phone: two rows of three and "all" as the ninth; a PC shows every one. */
const PHONE_TILES = 8;

/** The red front door reaches the status bar and the browser's own bars. */
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#a8121b' },
    { media: '(prefers-color-scheme: dark)', color: '#cc1822' },
  ],
};

export async function generateMetadata({ params }: PageProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { meta } = getDictionary(locale);
  return {
    title: meta.homeTitle,
    alternates: pageAlternates(locale, '/'),
    openGraph: shareCard(locale, { title: meta.homeTitle, description: meta.description }),
  };
}

/** Discounted products; none (or a failing call) simply means no deals shelf. */
async function loadDeals() {
  try {
    return (await fetchDeals()).items;
  } catch {
    return [];
  }
}

/** One category's shelf; a category that fails to load is left out, never the whole page. */
async function loadShelf(category: CategoryNode) {
  try {
    const { items } = await fetchShelf(category.slug);
    return { category, products: pickShelf(items, SHELF_SIZE) };
  } catch {
    return { category, products: [] };
  }
}

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);

  const [categories, deals] = await Promise.all([fetchCategories(), loadDeals()]);
  const loaded = await Promise.all(categories.slice(0, SHELF_COUNT).map(loadShelf));
  const shelves = loaded.filter((shelf) => shelf.products.length >= SHELF_MIN);

  return (
    <>
      <SiteHeader locale={locale} dict={dict} />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        <PageContainer wide className="flex flex-col gap-6 pb-4 md:gap-9 md:py-6">
          {/* The wordmark in the header is the visible name; this keeps one heading per page. */}
          <h1 className="sr-only">{dict.home.title}</h1>

          {/* Phones: the red band under the header holds the address and the search, and the
              delivery note goes last (`max-md:order-last`; `contents` lets it). From `md` the
              search is in the header and the three cards share one row. */}
          <div className="contents md:grid md:grid-cols-3 md:gap-3">
            <div className="mm-awning -mx-4 flex flex-col gap-3 bg-primary px-4 pt-1 pb-4 text-primary-foreground sm:-mx-6 sm:px-6 md:contents">
              {/* Delivery first, but never in the way: the catalog works without an address. */}
              <DeliveryAddressCard />
              <SearchForm locale={locale} dict={dict} className="text-foreground md:hidden" />
            </div>
            <DeliveryInfo dict={dict} />
          </div>

          {categories.length === 0 ? (
            <EmptyPanel
              icon={<BasketIcon width={28} height={28} />}
              title={dict.home.emptyTitle}
              description={dict.home.emptyHint}
            />
          ) : (
            <section aria-labelledby="categories-heading" className="flex flex-col gap-2 md:gap-3">
              <h2
                id="categories-heading"
                className="text-[20px] leading-7 font-bold tracking-[-0.015em] md:text-2xl"
              >
                {dict.home.categoriesHeading}
              </h2>
              <CategoryTiles
                categories={categories}
                locale={locale}
                label={dict.home.categoriesHeading}
                phoneLimit={PHONE_TILES}
                all={{ href: `/${locale}/catalog`, label: dict.home.seeAll }}
              />
            </section>
          )}

          {/* Real discounts only (an old price set in admin above today's); without any, no shelf. */}
          {deals.length > 0 ? (
            <ProductShelf
              id="shelf-deals"
              title={dict.home.deals.title}
              href={`/${locale}/deals`}
              seeAll={dict.home.seeAll}
              products={deals.slice(0, SHELF_SIZE)}
              accent
              priority
            />
          ) : null}

          {shelves.map(({ category, products }, index) => (
            <Fragment key={category.id}>
              <ProductShelf
                id={`shelf-${category.slug}`}
                title={localizedName(category, locale)}
                href={`/${locale}/c/${encodeURIComponent(category.slug)}`}
                seeAll={dict.home.seeAll}
                products={products}
                priority={index === 0 && deals.length === 0}
              />
              {/* Goods first, the sign-in offer right after the first shelf of them. */}
              {index === 0 ? <SessionNotice /> : null}
            </Fragment>
          ))}
          {shelves.length === 0 ? <SessionNotice /> : null}

          <CartBar />
          <ScrollTopButton />
        </PageContainer>
      </main>
    </>
  );
}
