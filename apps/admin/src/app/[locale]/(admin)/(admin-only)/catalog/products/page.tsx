import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { isLocale } from '@/i18n/locale';
import { ProductsList } from '@/components/catalog/products-list';

export default async function Page({ params }: PageProps<'/[locale]/catalog/products'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  // List filters and the page live in the URL (`useSearchParams`), which needs a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <ProductsList />
    </Suspense>
  );
}
