'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useI18n } from '@/i18n/context';
import { appSignInUrl } from '@/lib/auth/app-return';
import { navigateTo } from '@/lib/auth/navigate';
import { PageContainer } from './page-container';
import { LINK_BUTTON_PRIMARY, LINK_BUTTON_SECONDARY } from './ui-classes';

/**
 * `/<locale>/auth/app`: the last browser page of a sign-in started in the mobile app. It opens the
 * app by itself; Android browsers may refuse that without a tap, so there is a button too. The
 * address alone signs nobody in (the app that started the sign-in holds the binding cookie), but
 * the code is taken off the address bar at once, so it is neither copied nor kept in the history.
 */
export function AppReturn() {
  const { dict, locale } = useI18n();
  const params = useSearchParams();
  // Read once: the address is cleaned below.
  const [target] = useState(() => appSignInUrl(params));

  useEffect(() => {
    if (target === null) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    navigateTo(target);
  }, [target]);

  return (
    <PageContainer className="flex flex-col items-start gap-4 py-8">
      <h2 className="text-xl font-bold">
        {target === null ? dict.auth.callbackTitle : dict.auth.appReturn.title}
      </h2>
      <p>{target === null ? dict.auth.appReturn.startInApp : dict.auth.appReturn.hint}</p>
      {target === null ? (
        <Link href={`/${locale}`} className={LINK_BUTTON_SECONDARY}>
          {dict.auth.callbackBack}
        </Link>
      ) : (
        <a href={target} className={LINK_BUTTON_PRIMARY}>
          {dict.auth.appReturn.action}
        </a>
      )}
    </PageContainer>
  );
}
