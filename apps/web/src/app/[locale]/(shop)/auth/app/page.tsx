import { Suspense } from 'react';
import { AppReturn } from '@/components/app-return';
import { RouteHeader } from '@/components/route-header';

/** Where the API sends the browser when a sign-in was started in the mobile app. Never indexed. */
export const metadata = { robots: { index: false, follow: false } };

export default function AppReturnPage() {
  return (
    <>
      <RouteHeader />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        {/* `useSearchParams` needs a Suspense boundary. */}
        <Suspense fallback={null}>
          <AppReturn />
        </Suspense>
      </main>
    </>
  );
}
