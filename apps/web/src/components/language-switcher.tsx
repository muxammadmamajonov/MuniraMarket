'use client';

import { SUPPORTED_LOCALES, type Locale } from '@muniramarket/contracts';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { persistLocale, switchLocalePath } from '@/i18n/switch-locale';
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
 * profile's language setting (between the two sizes the header's profile link leads there). Each links to the same page in that language; choosing one also
 * stores it in the `locale` cookie, so the proxy honours it on the next visit to `/`.
 */
export function LanguageSwitcher({ locale, label, names }: LanguageSwitcherProps) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="shrink-0 max-lg:hidden">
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
              onClick={() => persistLocale(target)}
              className={`inline-flex min-h-11 min-w-10 items-center justify-center rounded-xl px-1.5 text-sm font-semibold uppercase hover:bg-white/12 aria-[current=true]:underline aria-[current=true]:decoration-2 aria-[current=true]:underline-offset-6 ${PRESS} ${FOCUS_RING_ON_BRAND}`}
            >
              {target}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
