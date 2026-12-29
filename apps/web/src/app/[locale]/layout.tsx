import { SUPPORTED_LOCALES, isLocale } from '@muniramarket/contracts';
import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { BottomNav } from '@/components/bottom-nav';
import { LocaleSync } from '@/components/locale-sync';
import { SignInSheetProvider } from '@/components/sign-in-sheet';
import { TelegramChrome } from '@/components/telegram-chrome';
import { getDictionary } from '@/i18n';
import { LocaleProvider } from '@/i18n/context';
import { CartProvider } from '@/lib/cart';
import { nonceFromContentSecurityPolicy } from '@/lib/csp';
import { readYandexMapsGeocoderApiKey, readYandexMapsJavaScriptApiKey } from '@/lib/maps/config';
import { MapsConfigProvider } from '@/lib/maps/use-yandex-maps';
import { SessionProvider } from '@/lib/session';
import { DEFAULT_SHARE_IMAGE, OG_LOCALE, siteOrigin } from '@/lib/site';
import { TELEGRAM_LOADER, TelegramProvider } from '@/lib/telegram';
import { BotUsernameProvider } from '@/lib/telegram/bot-link';
import { readTelegramBotUsername } from '@/lib/telegram/bot-username';
import { THEME_BOOT } from '@/lib/theme-boot';
import '../globals.css';

// Only the supported locales exist; anything else is a 404 without rendering.
export const dynamicParams = false;

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }));
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Zoom is left on (no `maximum-scale`, no `user-scalable=no`): disabling it fails WCAG 1.4.4.
  // Text inputs are 16px, so focusing one never zooms on iOS.
  // Lets `env(safe-area-inset-*)` work (notch / home indicator), including in the Mini App; the
  // shell pads by the `--mm-inset-*` variables built from it (globals.css).
  viewportFit: 'cover',
  // Keep bottom controls visible when the phone keyboard opens.
  interactiveWidget: 'resizes-content',
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f3ef' },
    { media: '(prefers-color-scheme: dark)', color: '#121214' },
  ],
};

export async function generateMetadata({ params }: LayoutProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { meta } = getDictionary(locale);
  return {
    // Resolves every relative URL in the metadata (canonical, hreflang, share images).
    metadataBase: new URL(siteOrigin()),
    title: meta.title,
    description: meta.description,
    // A page that sets its own `openGraph` replaces this object, so it repeats these fields.
    openGraph: {
      type: 'website',
      siteName: meta.title,
      locale: OG_LOCALE[locale],
      title: meta.title,
      description: meta.description,
      images: [DEFAULT_SHARE_IMAGE],
    },
    twitter: { card: 'summary' },
    // Generated from the shared mark by `scripts/export-brand.mts`.
    icons: {
      icon: [{ url: '/brand/munira-mark.svg', type: 'image/svg+xml' }],
      apple: [{ url: '/brand/munira-app-icon-180.png', sizes: '180x180' }],
    },
  };
}

export default async function RootLayout({ children, params }: LayoutProps<'/[locale]'>) {
  // The Content-Security-Policy nonce (src/proxy.ts) exists only on a live request, and Next can
  // apply it only while rendering that request. Opting the whole tree into dynamic rendering
  // means no page is prerendered at build time without a nonce.
  await connection();

  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  // Read per request like the other runtime settings; `null` (unset or malformed) keeps the map
  // picker in its custom "map unavailable" state and nothing is ever loaded from Yandex.
  const mapsApiKey = readYandexMapsJavaScriptApiKey();
  const geocoderApiKey = readYandexMapsGeocoderApiKey();
  // The per-request nonce from src/proxy.ts, for the inline script in `<head>`.
  const nonce = nonceFromContentSecurityPolicy((await headers()).get('content-security-policy'));

  return (
    // `suppressHydrationWarning` covers only this element's own attributes: the Telegram script
    // may run before hydration and sets `--tg-viewport-*` inline styles on <html>, which the
    // client render does not have. Nothing below <html> is affected.
    <html lang={locale} suppressHydrationWarning>
      <head>
        {/*
          Loads the official Telegram Web Apps script where the page may be a Mini App, and nothing
          in a plain browser (`lib/telegram/loader.ts`). That script is mutable and cannot be
          pinned with SRI; it comes from Telegram's own origin by design.
        */}
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: TELEGRAM_LOADER }}
        />
        {/* The customer's own light or dark mode, before the first paint. */}
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: THEME_BOOT }}
        />
      </head>
      <body>
        <LocaleProvider locale={locale}>
          <BotUsernameProvider username={readTelegramBotUsername()}>
            <TelegramProvider>
              <SessionProvider>
                <TelegramChrome />
                <LocaleSync />
                <CartProvider>
                  <MapsConfigProvider apiKey={mapsApiKey} geocoderApiKey={geocoderApiKey}>
                    {/* Bottom padding: the home indicator / Telegram's bottom inset, plus the mobile
                      tab bar while it is shown (`--mm-nav-h`, see globals.css). */}
                    <SignInSheetProvider>
                      {/* The first Tab stop: past the header, straight to the page (`<main>`). */}
                      <a
                        href="#content"
                        className="sr-only rounded-xl bg-foreground px-4 py-3 font-semibold text-background focus:not-sr-only focus:fixed focus:top-[calc(var(--mm-inset-top)+0.5rem)] focus:left-2 focus:z-50"
                      >
                        {getDictionary(locale).nav.skipToContent}
                      </a>
                      <div className="flex min-h-dvh flex-col pb-[calc(var(--mm-inset-bottom)+var(--mm-nav-h))]">
                        {/* Each page renders its own `SiteHeader` (title or logo) first. */}
                        {children}
                      </div>
                      <BottomNav />
                    </SignInSheetProvider>
                  </MapsConfigProvider>
                </CartProvider>
              </SessionProvider>
            </TelegramProvider>
          </BotUsernameProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
