import { isLocale } from '@muniramarket/contracts';
import { notFound } from 'next/navigation';
import { OrderDetailView } from '@/components/orders/order-detail-view';
import { PageContainer } from '@/components/page-container';
import { SiteHeader } from '@/components/site-header';
import { getDictionary } from '@/i18n';
import { firstParam } from '@/lib/catalog';
import { titledMetadata } from '@/lib/page-metadata';

export const generateMetadata = titledMetadata('order');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function OrderPage({
  params,
  searchParams,
}: PageProps<'/[locale]/orders/[id]'>) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !UUID.test(id)) notFound();
  // `?placed=1` after a new order, `?placed=found` when a retry was answered with an order an
  // earlier attempt had already created.
  const placedParam = firstParam((await searchParams)['placed']);
  const placed = placedParam === '1' || placedParam === 'found';
  const dict = getDictionary(locale);

  return (
    <>
      <SiteHeader locale={locale} dict={dict} title={dict.pageTitles.order} headingInPage />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        <PageContainer className="flex flex-col gap-4 py-6 md:pt-7">
          <OrderDetailView id={id} placed={placed} found={placedParam === 'found'} />
        </PageContainer>
      </main>
    </>
  );
}
