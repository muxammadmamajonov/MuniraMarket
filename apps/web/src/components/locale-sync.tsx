'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useI18n } from '@/i18n/context';
import { englishChosen, persistLocale, switchLocalePath } from '@/i18n/switch-locale';
import { useSession } from '@/lib/session';

/**
 * Keeps the URL locale a view of the saved preference: once signed in, the account's language
 * (set in the bot's onboarding or in Profile) wins over whatever link was opened, and the
 * `locale` cookie is updated to match. English is not an account language: choosing it is kept in
 * the cookie, and wins here until another language is chosen. Renders nothing; never writes the preference itself.
 */
export function LocaleSync() {
  const { locale } = useI18n();
  const { status, user } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const saved = status === 'authenticated' ? (user?.language ?? null) : null;

  useEffect(() => {
    if (saved === null) return;
    const wanted = englishChosen() ? 'en' : saved;
    if (wanted === locale) return;
    persistLocale(wanted);
    router.replace(switchLocalePath(pathname, wanted));
  }, [saved, locale, pathname, router]);

  return null;
}
