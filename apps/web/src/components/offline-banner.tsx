'use client';

import { useRouter } from 'next/navigation';
import { useI18n } from '@/i18n/context';
import { useIsOffline, useOnReconnect } from '@/lib/network-status';

/**
 * Localized banner shown while the browser is offline or the last API request could not reach the
 * server. It disappears by itself when connectivity returns, and the page's server-rendered part
 * (goods, prices) is fetched again, as the banner promises.
 */
export function OfflineBanner() {
  const { dict } = useI18n();
  const router = useRouter();
  const offline = useIsOffline();
  useOnReconnect(() => router.refresh());
  if (!offline) return null;

  return (
    <div
      role="status"
      data-testid="offline-banner"
      className="bg-warning-soft px-4 py-2 text-center text-sm font-medium text-warning"
    >
      {dict.offline.banner}
    </div>
  );
}
