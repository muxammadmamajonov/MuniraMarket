'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useThemeChoice } from '@/lib/theme-choice';
import { canGoBack, isCheckoutPath, isRootPath, parentFor } from '@/lib/back-navigation';
import {
  armFullscreenOnFirstGesture,
  disableVerticalSwipes,
  isMobileTelegram,
  requestFullscreenOnce,
  useAppliedTheme,
  useBackButton,
  useTelegram,
  useTelegramSafeArea,
} from '@/lib/telegram';

/** `--mm-brand-red` (packages/ui tokens); Telegram takes a literal colour. */
const BRAND_RED = '#a8121b';
/** `--mm-color-background` in each mode. */
const PAGE_COLOR = { light: '#f5f3ef', dark: '#121214' } as const;

/**
 * Mounts Telegram's native chrome for the current page. Renders nothing.
 *
 * - BackButton: the app's only back control (pages draw none). Hidden on the root pages (the
 *   four bottom-nav tabs), shown everywhere else. It goes back in history, or, when there is no
 *   history (the Mini App was opened straight on a product), replaces the page with its logical
 *   parent: a product's category, a category's catalog (see `lib/back-navigation.ts`). On the
 *   checkout page it always goes to the cart, whatever the history holds. The listener is
 *   removed and the button hidden on unmount (`useBackButton`).
 * - MainButton: hidden by default; pages that use it (product, cart, checkout) claim it
 *   themselves with `useMainButton`.
 * - Theme: the customer's light or dark choice, else the chat's, with its colours on the tokens.
 * - Fullscreen (phones only): requested once at launch. Older clients which cannot accept that
 *   request get one first-touch fallback. A refusal leaves the expanded mode. Vertical swipes
 *   scroll instead of closing.
 * - Safe areas: mirrors `safeAreaInset` / `contentSafeAreaInset` (and their change events) onto
 *   the CSS variables the shell pads by (see `lib/telegram/safe-area.ts`).
 */
export function TelegramChrome() {
  const pathname = usePathname();
  const router = useRouter();
  const telegram = useTelegram();
  const webApp = telegram.kind === 'telegram' ? telegram.webApp : null;

  useAppliedTheme();
  useTelegramSafeArea();

  useBackButton({
    visible: !isRootPath(pathname),
    onClick: () => {
      if (!isCheckoutPath(pathname) && canGoBack()) router.back();
      // `replace`, not `push`: the deep-linked page is not left behind the parent, so the next
      // press keeps climbing (product -> category -> catalog) instead of bouncing back.
      else router.replace(parentFor(pathname));
    },
  });

  useEffect(() => {
    disableVerticalSwipes(webApp);
    if (!isMobileTelegram(webApp)) return;
    // Request on launch: pressing the bot's Open App / menu button was the user gesture. This
    // avoids the initial compact sheet seen on iOS. A client that rejects it still gets one
    // first-touch retry for compatibility with older Telegram builds.
    const requested = requestFullscreenOnce(webApp);
    return requested ? undefined : armFullscreenOnFirstGesture(webApp);
  }, [webApp]);

  // The home page's header is brand red up to the status bar; telling Telegram so makes it pick
  // light status-bar icons there (and colours its own header outside fullscreen).
  const home = pathname.split('/').filter(Boolean).length <= 1;
  const choice = useThemeChoice();
  useEffect(() => {
    if (webApp === null) return;
    // A mode of the customer's own can differ from the chat's: then the page's literal colour.
    const page = choice === 'system' ? 'secondary_bg_color' : PAGE_COLOR[choice];
    webApp.setHeaderColor?.(home ? BRAND_RED : page);
    webApp.setBackgroundColor?.(page);
  }, [webApp, home, choice]);

  // The browser's own bars take the `theme-color` of the mode shown, not of the system's. Next
  // puts new tags in `<head>` on some navigations, so those are followed too.
  useEffect(() => {
    if (choice === 'system') return undefined;
    const original = new Map<HTMLMetaElement, string>();
    const apply = () => {
      for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
        if (original.has(meta)) continue;
        original.set(meta, meta.media);
        meta.media = meta.media.includes(choice) ? 'all' : 'not all';
      }
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true });
    return () => {
      observer.disconnect();
      for (const [meta, media] of original) meta.media = media;
    };
  }, [choice]);

  // A MainButton left visible by a previous page of the same webview must not leak onto pages
  // that do not use it.
  useEffect(() => {
    webApp?.MainButton.hide();
  }, [webApp]);

  return null;
}
