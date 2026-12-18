import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { isLocale } from '@/i18n/locale';
import { AuditView } from '@/components/audit/audit-view';

export default async function Page({ params }: PageProps<'/[locale]/audit'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  // List filters and the page live in the URL (`useSearchParams`), which needs a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <AuditView />
    </Suspense>
  );
}
