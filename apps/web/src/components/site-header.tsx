import type { Locale } from '@muniramarket/contracts';
import { cx } from '@muniramarket/ui';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Dictionary } from '@/i18n';
import { AccountMenu } from './account-menu';
import { BackParent } from './back-parent';
import { CartLink } from './cart-link';
import { GridIcon, ReceiptIcon, UserIcon } from './icons';
import { LanguageSwitcher } from './language-switcher';
import { OfflineBanner } from './offline-banner';
import { PageContainer } from './page-container';
import { SearchForm } from './search-form';
import { FOCUS_RING_ON_BRAND, PAGE_TITLE, PRESS } from './ui-classes';
import { Wordmark } from './wordmark';

export interface SiteHeaderProps {
  locale: Locale;
  dict: Dictionary;
  /**
   * The page title, shown where the home page shows the logo (and the page's only `h1`). Omit it
   * on the home page. `null`: an inner page whose title is not known yet (loading), so the slot
   * stays empty instead of flashing the logo.
   */
  title?: string | null | undefined;
  /** Where Telegram's BackButton leads when there is no history (see `lib/back-navigation.ts`). */
  parentHref?: string;
  /** The search page's current query, kept in the header's search field on wide screens. */
  query?: string;
  /**
   * Where the page shows its own name on wide screens (the product page prints it next to the
   * photo): the heading stays for screen readers, without the visible line under the header.
   */
  ownTitle?: boolean;
  /**
   * The page prints its own `h1` (an order: its number, known only once it has loaded). The title
   * here is then a plain caption of the phone header, and there is no visible copy below it.
   */
  headingInPage?: boolean;
  /** Phones only: a row that stays under the title while the page scrolls (the catalog's search). */
  below?: ReactNode;
  /** Same meaning as `PageContainer`'s: lines the visible title up with the page under it. */
  wide?: boolean;
  /** The page's content is one narrow column (`max-w-xl`: the profile pages). */
  narrow?: boolean;
}

const NAV_LINK =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-2.5 text-sm font-semibold ' +
  `hover:bg-white/12 ${PRESS} ${FOCUS_RING_ON_BRAND}`;

/**
 * Sticky header, rendered by each page (so its title is in the server HTML, never swapped in
 * after hydration). Padded by the top and side safe-area insets (notch, Telegram fullscreen,
 * landscape).
 *
 * The shop sign is deep red, and so is the storefront's front door: the home page on phones and
 * every page from `md` up carry a solid red bar with the white logo. On phones the inner pages
 * keep the calm page colour and show their title in the logo's slot, cut with an ellipsis when
 * long. There is no back button: inside Telegram the native BackButton does that job, in a
 * browser the browser's own.
 *
 * On phones the title (or wordmark) is all it holds: orders, cart and the account live in the
 * bottom tab bar (`bottom-nav.tsx`). From `md` up it is the main navigation (catalog, search,
 * orders, cart, profile, language and, in a browser, signing out), and the page's title moves to its own line under
 * the bar (the same `h1` stays in the header for screen readers).
 *
 * Telegram fullscreen on a phone: the header is exactly Telegram's own control row
 * (`--mm-tg-content-top` tall, right under the status bar), and the title or logo is centred
 * between the native Close and "…" buttons, kept clear of them by `--mm-tg-controls` on each side.
 * Everything else on the page starts below it, so nothing ever sits under Telegram's buttons.
 *
 * Solid background, no `backdrop-filter`: a blurred sticky bar is re-composited on every scroll
 * frame, which is what made scrolling stutter in Android webviews.
 */
export function SiteHeader({
  locale,
  dict,
  title,
  parentHref,
  query,
  ownTitle = false,
  headingInPage = false,
  below,
  wide = false,
  narrow = false,
}: SiteHeaderProps) {
  const home = `/${locale}`;
  const homeLabel = `${dict.meta.title}: ${dict.nav.home}`;
  const isHome = title === undefined;
  const Title = headingInPage ? 'p' : 'h1';

  return (
    <>
      <header
        data-page-header={isHome ? 'logo' : 'title'}
        className={`sticky top-0 z-40 pt-(--mm-inset-top) pr-(--mm-inset-right) pl-(--mm-inset-left) max-md:[:root[data-tg-fullscreen]_&]:border-transparent max-md:[:root[data-tg-fullscreen]_&]:pt-(--mm-safe-top) md:bg-primary md:text-primary-foreground ${
          isHome
            ? 'bg-primary text-primary-foreground'
            : 'border-border bg-background max-md:border-b'
        }`}
      >
        {/* In Telegram fullscreen the row is Telegram's control row: centred logo or title, no
            nav (the tab bar has it), height taken from Telegram's content inset (44px if it
            reports none). */}
        <PageContainer
          wide
          className="flex min-h-14 items-center justify-between gap-x-1 py-1.5 max-md:[:root[data-tg-fullscreen]_&]:h-[max(2.75rem,var(--mm-tg-content-top))] max-md:[:root[data-tg-fullscreen]_&]:min-h-0 max-md:[:root[data-tg-fullscreen]_&]:justify-center max-md:[:root[data-tg-fullscreen]_&]:py-0 md:min-h-18 md:gap-x-3"
        >
          <Link
            href={home}
            aria-label={homeLabel}
            data-testid={isHome ? 'header-logo' : 'header-home'}
            className={`-ml-1 min-h-11 shrink-0 items-center rounded-xl px-1 [--mm-color-wordmark-primary:#fff] [--mm-color-wordmark-secondary:#fff] max-md:[:root[data-tg-fullscreen]_&]:ml-0 ${isHome ? 'inline-flex' : 'hidden md:inline-flex'} ${PRESS} ${FOCUS_RING_ON_BRAND}`}
          >
            <Wordmark name={dict.meta.title} />
          </Link>
          {isHome || title === null ? null : (
            <Title
              data-testid="header-title"
              title={title}
              aria-hidden={headingInPage ? true : undefined}
              className={`min-w-0 flex-1 truncate text-[17px] leading-6 font-semibold tracking-[-0.01em] max-md:[:root[data-tg-fullscreen]_&]:max-w-[calc(100%-2*var(--mm-tg-controls))] max-md:[:root[data-tg-fullscreen]_&]:text-center ${headingInPage ? 'md:hidden' : 'md:sr-only'}`}
            >
              {title}
            </Title>
          )}
          <div className="flex min-w-0 flex-1 items-center gap-x-2 max-md:hidden">
            <Link
              href={`/${locale}/catalog`}
              className={`inline-flex min-h-12 shrink-0 items-center gap-2 rounded-2xl bg-white/14 px-4 text-sm font-semibold hover:bg-white/22 ${PRESS} ${FOCUS_RING_ON_BRAND}`}
            >
              <GridIcon width={20} height={20} />
              {dict.nav.catalog}
            </Link>
            <SearchForm
              locale={locale}
              dict={dict}
              {...(query === undefined ? {} : { defaultValue: query })}
              className="min-w-0 flex-1 text-foreground"
              compact
            />
            <nav aria-label={dict.nav.mainNavigation} className="flex shrink-0 items-center">
              <Link href={`/${locale}/orders`} aria-label={dict.nav.orders} className={NAV_LINK}>
                <ReceiptIcon />
                <span className="max-xl:sr-only">{dict.nav.orders}</span>
              </Link>
              <CartLink className={NAV_LINK} />
              <Link href={`/${locale}/profile`} aria-label={dict.nav.profile} className={NAV_LINK}>
                <UserIcon />
              </Link>
            </nav>
            <LanguageSwitcher locale={locale} label={dict.language.label} names={dict.language} />
            <AccountMenu />
          </div>
        </PageContainer>
        {below === undefined ? null : (
          <PageContainer wide className="pb-2.5 md:hidden">
            {below}
          </PageContainer>
        )}
      </header>
      {parentHref === undefined ? null : <BackParent href={parentHref} />}
      {/* Below the header: the header pads itself by the top safe-area inset, so a banner above
          it would sit under the notch / status bar in fullscreen and installed modes. */}
      <OfflineBanner />
      {isHome || title === null || ownTitle || headingInPage ? null : (
        // The visible copy of the header's `h1` for wide screens, so not announced twice.
        <PageContainer
          wide={wide}
          aria-hidden="true"
          className={cx('pt-7 max-md:hidden', narrow && 'max-w-xl')}
        >
          <p className={`${PAGE_TITLE} text-balance`}>{title}</p>
        </PageContainer>
      )}
    </>
  );
}
