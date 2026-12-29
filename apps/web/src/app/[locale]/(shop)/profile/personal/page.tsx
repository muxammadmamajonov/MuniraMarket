import { isLocale } from '@muniramarket/contracts';
import { notFound } from 'next/navigation';
import { PageContainer } from '@/components/page-container';
import { PersonalInfoView } from '@/components/profile/personal-info-view';
import { SiteHeader } from '@/components/site-header';
import { getDictionary } from '@/i18n';
import { titledMetadata } from '@/lib/page-metadata';

export const generateMetadata = titledMetadata('personal');

export default async function PersonalInfoPage({
  params,
}: PageProps<'/[locale]/profile/personal'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);

  return (
    <>
      <SiteHeader
        locale={locale}
        dict={dict}
        title={dict.pageTitles.personal}
        parentHref={`/${locale}/profile`}
        narrow
      />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        <PageContainer className="flex max-w-xl flex-col gap-6 py-4">
          <PersonalInfoView />
        </PageContainer>
      </main>
    </>
  );
}
