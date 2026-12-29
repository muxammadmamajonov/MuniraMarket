import { isLocale } from '@muniramarket/contracts';
import { notFound } from 'next/navigation';
import { PageContainer } from '@/components/page-container';
import { AddressEditorView } from '@/components/profile/address-editor-view';
import { SiteHeader } from '@/components/site-header';
import { getDictionary } from '@/i18n';
import { titledMetadata } from '@/lib/page-metadata';

export const generateMetadata = titledMetadata('address');

export default async function EditAddressPage({
  params,
}: PageProps<'/[locale]/profile/addresses/[id]'>) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);

  return (
    <>
      <SiteHeader
        locale={locale}
        dict={dict}
        title={dict.pageTitles.address}
        parentHref={`/${locale}/profile/addresses`}
        narrow
      />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        <PageContainer className="flex max-w-xl flex-col gap-6 py-4">
          <AddressEditorView addressId={id} />
        </PageContainer>
      </main>
    </>
  );
}
