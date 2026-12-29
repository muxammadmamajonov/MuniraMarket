'use client';

import { SUPPORTED_LOCALES, isAccountLanguage, type Locale } from '@muniramarket/contracts';
import { usePathname, useRouter } from 'next/navigation';
import { useId, useState, useTransition } from 'react';
import { useI18n } from '@/i18n/context';
import { currentPageIn, persistLocale } from '@/i18n/switch-locale';
import { saveLanguage } from '@/lib/api/profile';
import { useSession } from '@/lib/session';
import { CheckIcon } from './icons';
import { FOCUS_RING } from './ui-classes';

/**
 * Profile › Language: a native checkmark list (wide screens also have the header's
 * `LanguageSwitcher`, which saves the same way). Signed in, it is saved as the account's language
 * (`PUT /me/language`, the same value the bot uses); the URL then follows it. A visitor without
 * an account only has the browser: the choice goes to the `locale` cookie. So does English, which
 * the bot does not speak. Either way the URL prefix is just the visible form of the saved value.
 */
export function LanguageSetting() {
  const { dict, locale } = useI18n();
  const { status, apiFetch, applyUser } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const [saving, setSaving] = useState<Locale | null>(null);
  const hintId = useId();

  async function choose(target: Locale) {
    if (target === locale || saving !== null) return;
    setFailed(false);
    if (status === 'authenticated' && isAccountLanguage(target)) {
      setSaving(target);
      try {
        applyUser(await saveLanguage(apiFetch, target));
      } catch {
        setSaving(null);
        setFailed(true);
        return;
      }
    }
    persistLocale(target);
    startTransition(() => router.replace(currentPageIn(pathname, target)));
  }

  const busy = saving !== null || pending;

  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="radiogroup"
        aria-label={dict.language.label}
        aria-describedby={hintId}
        aria-busy={busy}
        className="flex flex-col overflow-hidden rounded-3xl bg-surface"
      >
        {SUPPORTED_LOCALES.map((target) => {
          const active = target === locale;
          return (
            <button
              key={target}
              type="button"
              role="radio"
              aria-checked={active}
              lang={target}
              disabled={busy && !active}
              data-testid={`language-option-${target}`}
              onClick={() => void choose(target)}
              className={
                'relative flex min-h-13 w-full items-center gap-3 px-4 py-2.5 text-left text-[17px] ' +
                'before:absolute before:top-0 before:right-0 before:left-4 before:h-px before:bg-hairline first:before:hidden ' +
                `transition-colors duration-150 hover:bg-surface-muted active:bg-surface-muted disabled:opacity-60 ${FOCUS_RING} focus-visible:-outline-offset-2`
              }
            >
              <span className="min-w-0 flex-1 truncate">{dict.language[target]}</span>
              {saving === target ? (
                <span
                  aria-hidden="true"
                  className="size-4 shrink-0 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground motion-reduce:animate-none"
                />
              ) : active ? (
                <CheckIcon
                  width={20}
                  height={20}
                  aria-hidden="true"
                  className="shrink-0 text-primary"
                  strokeWidth={2.5}
                />
              ) : null}
            </button>
          );
        })}
      </div>
      <p id={hintId} className="px-4 text-[13px] leading-[18px] text-muted-foreground">
        {dict.profile.languageHint}
      </p>
      {failed ? (
        <p role="alert" className="px-4 text-sm font-medium text-danger">
          {dict.profile.languageFailed}
        </p>
      ) : null}
    </div>
  );
}
