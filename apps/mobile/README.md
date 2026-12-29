# MuniraMarket mobile app (Android and iOS)

The shopper app for MuniraMarket, built with Expo (SDK 58), Expo Router and TypeScript. Phase 1
is a fast, native-feeling catalog with a cart on the device. Orders are still placed on the
website.

Checked in the iOS Simulator (iPhone 17, iOS 27.2) against production data: home, category,
product, cart and the language switch. Android has not been run yet.

## What phase 1 covers

- **Bottom tabs**: Home, Catalog, Cart (with an item-count badge), Profile. Native tab bars
  (`expo-router/native-tabs`): Liquid Glass on iOS 26+, Material 3 on Android.
- **Home**: a search field, a grid of category tiles with pictures, and a horizontal shelf of
  in-stock products for each top-level category. "See all" opens the category.
- **Catalog**: every top-level category as a picture tile.
- **Category page**: subcategory chips, an "in stock only" filter and an infinite two-column
  product grid (three columns on wide screens, one with accessibility text sizes).
- **Search**: debounced search (from 2 letters) with the same infinite grid.
- **Product cards**: photo on a soft tile, price first and bold (old price struck through when it
  is really higher), a two-line name, the unit or stock warning, and a round "+" that turns into a
  "− qty +" stepper. Every box has a fixed size, so nothing jumps while photos load.
- **Product page**: large photo, price and price-per-unit, name, stock state, category link, brand,
  SKU, description, and an add-to-cart button that becomes a stepper.
- **Cart**: lines with steppers and line totals, the estimated total, and **"Buyurtma berish"**
  (place order), which opens the website cart, `https://muniramarket.uz/<locale>/cart`, in the
  system browser. The app cart is **not** transferred to the website in phase 1: the shopper
  checks out on the site with the site's own cart (see phase 2).
- **Profile**: language switch (O‘zbekcha / Русский / English, saved on the device), links to the
  website and to "My orders" on the website, and a note that sign-in is coming.
- **Loading and errors**: placeholders in the shape of the content; a failed request shows one
  "try again" action, and a failed background refresh never replaces what is already on screen.
- **Large text**: tiles and cards take fewer columns as the system text size grows
  (`src/lib/layout.ts`), so prices are never cut.
- Brand colour `#a8121b`, light and dark mode, safe areas, tap targets of 44–48 pt or more,
  VoiceOver / TalkBack labels on all controls.

### Data

The app reads the public storefront API through the website origin, the same endpoints the web
uses (`apps/web/src/lib/api/server.ts`):

- `GET /api/v1/categories`: category tree
- `GET /api/v1/products?category=&q=&in_stock=&sort=&page=&page_size=`: listings (page size 24;
  the API allows up to 48)
- `GET /api/v1/products/{slug}`: product page, also used to refresh cart lines

It never calls cart, checkout or auth endpoints. Types come from `@muniramarket/contracts`.
Product and category names are localized like on the web (`name_uz` / `name_ru`, plus `name_en`
if the API ever sends it), with fallbacks when a translation is blank (`src/lib/localize.ts`).
`image_url` may be a bare path (`/products/x.webp`); it is resolved against the origin
(`src/lib/origin.ts`). Prices use the web's format: `12 500 so‘m` / `12 500 сум`
(`src/lib/format-uzs.ts`).

The cart is a reducer (`src/lib/cart.ts`) persisted to AsyncStorage. Each line keeps a snapshot of
the product; open screens refresh it from the API, lower quantities to the current stock and mark
lines whose product has run out or disappeared. The total is an estimate: the server computes the
real total at checkout.

### Configuration

| Variable                 | Default                   | Purpose                                                                                                                                                      |
| ------------------------ | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `EXPO_PUBLIC_API_ORIGIN` | `https://muniramarket.uz` | Storefront origin for the API, images and website links. Read in `app.config.ts` (`extra.apiOrigin`). Anything that is not http(s) falls back to production. |

For a local stack, point it at the web dev server on your LAN IP (not `localhost`, which is the
phone itself): `EXPO_PUBLIC_API_ORIGIN=http://192.168.1.10:3000 pnpm --filter @muniramarket/mobile start`.

## Running it

Requirements: Node 24+, pnpm (the repo's `packageManager`), and for native builds Xcode with an
iOS Simulator and CocoaPods, or Android Studio with an emulator.

```bash
pnpm install                               # from the repo root
cd apps/mobile

pnpm ios       # expo run:ios: builds the native app and opens the iOS Simulator
pnpm android   # expo run:android: builds and opens on an emulator or USB device
pnpm start     # Metro only, for an already installed development build
```

`ios/` and `android/` are generated (Continuous Native Generation) and git-ignored; configure
native settings in `app.config.ts`, never by editing those folders.

Run `pnpm ios` without `CI=1`: in CI mode Metro does not watch files, so edits never reload.

If `pod install` fails with `Unicode Normalization not appropriate for ASCII-8BIT`, run it with a
UTF-8 locale: `export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8`.

All native modules used are part of the Expo SDK, so Expo Go for SDK 58 should also run it
(`pnpm start`, then open it in Expo Go); a development build (`pnpm ios` / `pnpm android`) is the
supported path.

### Checks

```bash
pnpm --filter @muniramarket/mobile typecheck   # tsc --noEmit
pnpm --filter @muniramarket/mobile lint        # eslint-config-expo
pnpm --filter @muniramarket/mobile test        # vitest: localization, prices, image URLs, cart reducer
cd apps/mobile && npx expo-doctor
```

These run in CI with the rest of the workspace (`pnpm typecheck`, `pnpm lint`, `pnpm test`). CI
does not build the native app.

## Layout

```
src/app/            Expo Router routes only (tabs, product/[slug], category/[slug], search)
src/screens/        screen bodies rendered by the routes
src/components/     product card, photo tile, stepper, chips, buttons, empty/error states
src/hooks/          data fetching (TanStack Query), palette, formatting
src/state/          cart and language providers (AsyncStorage)
src/lib/            pure logic with unit tests
src/i18n/           uz / ru / en strings (the compiler checks that all keys exist)
```

## Phase 2

- **Sign-in on the phone.** The website signs in with Telegram (OIDC in the browser, or Mini App
  `initData`), and both end in an HTTP-only session cookie scoped to the website. A native app
  needs an API change first: for example an OIDC flow with a custom-scheme or universal-link
  redirect (`muniramarket://auth`) and PKCE, returning a token the app keeps in
  `expo-secure-store`, or a phone-number OTP flow. Not built in phase 1 on purpose.
- **Server cart and checkout in the app.** After sign-in: sync the device cart to
  `/api/v1/cart`, then quote and place orders (`/checkout/quote`, `POST /orders` with an
  `Idempotency-Key`) with the delivery-address map, so "Buyurtma berish" no longer leaves the app.
  Until then the website's cart is separate from the app's.
- **Orders**: order list and status in the app instead of links to the website.
- **Push notifications** for order status (Expo Notifications, APNs and FCM keys), sent by the
  Core API or the Telegram service.
- **Store accounts.** Neither an Apple Developer account nor a Google Play Console account is set
  up yet. Both are needed before TestFlight / internal testing; bundle id and package are
  `uz.muniramarket.app` (`app.config.ts`).
- **EAS**: `eas.json` with `development`, `preview` (internal distribution) and `production`
  build profiles, EAS Submit, and EAS Update channels for over-the-air fixes.
- Deep links from the website (`https://muniramarket.uz/uz/products/<slug>` opening the app)
  via iOS associated domains and Android app links.
