import { isLocale } from '@muniramarket/contracts';
import { notFound } from 'next/navigation';
import { CartView } from '@/components/cart-view';
import { PageContainer } from '@/components/page-container';
import { SiteHeader } from '@/components/site-header';
import { getDictionary } from '@/i18n';
import { titledMetadata } from '@/lib/page-metadata';

export const generateMetadata = titledMetadata('cart');

/*
 * Telegram MainButton: `CartView` claims it ("Rasmiylashtirish — <total>", which opens the
 * checkout) once the cart is loaded, has lines and no line has an issue. It stays hidden for an
 * empty or problematic cart, and is released again when this page unmounts.
 */
export default async function CartPage({ params }: PageProps<'/[locale]/cart'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);

  return (
    <>
      <SiteHeader locale={locale} dict={dict} title={dict.pageTitles.cart} />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        <PageContainer className="flex flex-col gap-4 py-4">
          <CartView />
        </PageContainer>
      </main>
    </>
  );
}
