'use client';

import { SUPPORTED_LOCALES, isAccountLanguage, type Locale } from '@muniramarket/contracts';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type MouseEvent } from 'react';
import { useI18n } from '@/i18n/context';
import { currentPageIn, persistLocale, switchLocalePath } from '@/i18n/switch-locale';
import { saveLanguage } from '@/lib/api/profile';
import { useSession } from '@/lib/session';
import { FOCUS_RING_ON_BRAND, PRESS } from './ui-classes';

export interface LanguageSwitcherProps {
  locale: Locale;
  /** Accessible name of the navigation landmark, e.g. "Language". */
  label: string;
  /** Native display name of each language: the accessible name of its link. */
  names: Record<Locale, string>;
}

/**
 * UZ / RU / EN on the red header bar of wide screens, where there is no tab bar leading to the
 * profile's language setting (between the two sizes the header's profile link leads there). Each
 * links to the same page in that language; choosing one also stores it in the `locale` cookie, so
 * the proxy honours it on the next visit to `/`. Signed in, it is saved to the account first, as
 * in `LanguageSetting`: the account's language wins over the URL (`LocaleSync`), so without that
 * the page would switch straight back.
 */
export function LanguageSwitcher({ locale, label, names }: LanguageSwitcherProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { dict } = useI18n();
  const { status, apiFetch, applyUser } = useSession();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const choose = async (event: MouseEvent, target: Locale) => {
    // A new tab or window is the browser's business.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (saving) return;
    setFailed(false);
    if (status === 'authenticated' && isAccountLanguage(target)) {
      setSaving(true);
      try {
        const user = await saveLanguage(apiFetch, target);
        persistLocale(target);
        applyUser(user);
      } catch {
        setFailed(true);
        return;
      } finally {
        setSaving(false);
      }
    } else {
      persistLocale(target);
    }
    router.push(currentPageIn(pathname, target));
  };

  return (
    <nav aria-label={label} aria-busy={saving} className="relative shrink-0 max-lg:hidden">
      <ul className="flex items-center">
        {SUPPORTED_LOCALES.map((target) => (
          <li key={target}>
            <Link
              href={switchLocalePath(pathname, target)}
              prefetch={false}
              lang={target}
              hrefLang={target}
              aria-label={names[target]}
              aria-current={target === locale ? 'true' : undefined}
              onClick={(event) => void choose(event, target)}
              className={`inline-flex min-h-11 min-w-10 items-center justify-center rounded-xl px-1.5 text-sm font-semibold uppercase hover:bg-white/12 aria-[current=true]:underline aria-[current=true]:decoration-2 aria-[current=true]:underline-offset-6 ${PRESS} ${FOCUS_RING_ON_BRAND}`}
            >
              {target}
            </Link>
          </li>
        ))}
      </ul>
      {failed ? (
        <p
          role="alert"
          className="mm-enter absolute top-full right-0 z-10 w-64 rounded-2xl bg-surface p-3 text-sm font-medium text-danger shadow-lg"
        >
          {dict.profile.languageFailed}
        </p>
      ) : null}
    </nav>
  );
}
