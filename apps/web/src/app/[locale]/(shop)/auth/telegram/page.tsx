import { Suspense } from 'react';
import { LoginCallback } from '@/components/login-callback';
import { RouteHeader } from '@/components/route-header';

/** Where the API sends the browser when Telegram sign-in did not complete. Never indexed. */
export const metadata = { robots: { index: false, follow: false } };

export default function TelegramLoginCallbackPage() {
  return (
    <>
      <RouteHeader />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        {/* `useSearchParams` needs a Suspense boundary. */}
        <Suspense fallback={null}>
          <LoginCallback />
        </Suspense>
      </main>
    </>
  );
}
