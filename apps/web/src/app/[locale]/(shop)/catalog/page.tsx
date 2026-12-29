import { isLocale } from '@muniramarket/contracts';
import { notFound } from 'next/navigation';
import { CartBar } from '@/components/cart-bar';
import { CatalogSections } from '@/components/catalog-sections';
import { EmptyPanel } from '@/components/empty-panel';
import { BasketIcon } from '@/components/icons';
import { PageContainer } from '@/components/page-container';
import { ScrollTopButton } from '@/components/scroll-top-button';
import { SearchForm } from '@/components/search-form';
import { SiteHeader } from '@/components/site-header';
import { getDictionary } from '@/i18n';
import { fetchCategories } from '@/lib/api/server';
import { titledMetadata } from '@/lib/page-metadata';

export const generateMetadata = titledMetadata('catalog', { indexable: true, path: '/catalog' });

/** The whole catalog: search, and every aisle with its shelves. The "Catalog" tab lands here. */
export default async function CatalogPage({ params }: PageProps<'/[locale]/catalog'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);
  const t = dict.catalogPage;
  const categories = await fetchCategories();

  return (
    <>
      <SiteHeader
        locale={locale}
        dict={dict}
        title={dict.pageTitles.catalog}
        below={<SearchForm locale={locale} dict={dict} />}
        wide
      />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        <PageContainer wide className="flex flex-col gap-4 pt-2 pb-4 md:pt-4">
          {categories.length === 0 ? (
            <EmptyPanel
              icon={<BasketIcon width={28} height={28} />}
              title={t.emptyTitle}
              description={t.emptyHint}
            />
          ) : (
            <CatalogSections categories={categories} locale={locale} seeAll={dict.home.seeAll} />
          )}
          <CartBar />
          <ScrollTopButton />
        </PageContainer>
      </main>
    </>
  );
}
