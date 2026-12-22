'use client';

import { useRouter } from 'next/navigation';
import { startTransition, useEffect } from 'react';
import { RouteHeader } from '@/components/route-header';
import { ErrorView } from '@/components/status-views';

/**
 * Error boundary for every page under a locale (for example when the Core API is unreachable).
 * Details are never shown: in production Next replaces the message with a digest anyway.
 */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();

  useEffect(() => {
    // Server-side details are logged by Next; this records only the opaque digest.
    console.error('Page error', error.digest ?? '');
  }, [error]);

  return (
    <>
      <RouteHeader kind="error" />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        <ErrorView
          onRetry={() => {
            // Re-run the server render, then clear the boundary once fresh data has arrived.
            startTransition(() => {
              router.refresh();
              reset();
            });
          }}
        />
      </main>
    </>
  );
}
