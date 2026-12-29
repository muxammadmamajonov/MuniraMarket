import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Storefront origin the app talks to (`<origin>/api/v1/...`) and takes the address map from. Override per build with `EXPO_PUBLIC_API_ORIGIN`, e.g. a staging site or a LAN dev
 * server. The app validates it at runtime and falls back to production when it is not http(s).
 */
const API_ORIGIN = process.env.EXPO_PUBLIC_API_ORIGIN ?? 'https://muniramarket.uz';

/** The shop's bot: customers verify their phone number there. Public, not a secret. */
const BOT_USERNAME = process.env.EXPO_PUBLIC_BOT_USERNAME ?? 'MuniraMarketBot';

const LOCATION_REASON =
  'Yetkazish manzilini xaritada tez topish uchun. / Чтобы быстрее найти адрес доставки на карте.';

const BRAND = '#a8121b';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'MuniraMarket',
  slug: 'muniramarket',
  version: '0.3.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'muniramarket',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: 'uz.muniramarket.app',
    supportsTablet: false,
    infoPlist: {
      NSLocationWhenInUseUsageDescription: LOCATION_REASON,
    },
  },
  android: {
    package: 'uz.muniramarket.app',
    // Only for "my location" on the address map; the shopper is asked there.
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'],
    adaptiveIcon: {
      backgroundColor: BRAND,
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    'expo-localization',
    [
      'expo-splash-screen',
      {
        backgroundColor: BRAND,
        image: './assets/images/splash-icon.png',
        imageWidth: 160,
        dark: { backgroundColor: '#5c0a0f', image: './assets/images/splash-icon.png' },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    apiOrigin: API_ORIGIN,
    botUsername: BOT_USERNAME,
  },
});
