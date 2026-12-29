import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, useColorScheme } from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { shouldRetry } from '@/lib/api';
import { CartProvider } from '@/state/cart';
import { CartSyncProvider } from '@/state/cart-sync';
import { LocaleProvider, useLocale } from '@/state/locale';
import { SessionProvider } from '@/state/session';

SplashScreen.preventAutoHideAsync().catch(() => {});

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetry, refetchOnWindowFocus: true },
    },
  });
}

/** Refetch stale queries when the app comes back to the foreground. */
function useAppFocus() {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      focusManager.setFocused(status === 'active');
    });
    return () => subscription.remove();
  }, []);
}

function RootStack() {
  const scheme = useColorScheme();
  const palette = usePalette();
  const { t } = useLocale();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: {
      ...base.colors,
      primary: palette.brandText,
      background: palette.background,
      card: palette.background,
      text: palette.text,
      border: palette.border,
      notification: palette.brand,
    },
  };

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <ThemeProvider value={theme}>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          headerTintColor: palette.brandText,
          headerTitleStyle: { color: palette.text },
          contentStyle: { backgroundColor: palette.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t.tabs.home }} />
        <Stack.Screen name="product/[slug]" options={{ title: '' }} />
        <Stack.Screen name="checkout" options={{ title: t.checkout.title }} />
        <Stack.Screen name="orders/index" options={{ title: t.orders.title }} />
        <Stack.Screen name="orders/[id]" options={{ title: '' }} />
        <Stack.Screen name="category/[slug]" options={{ title: t.catalog.title }} />
        {/* The search field sits right under the header and does not scroll, so the header must take
            up space. The default iOS 26 glass header floats over the content instead. */}
        <Stack.Screen name="search" options={{ title: t.search.title, headerTransparent: false }} />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(createQueryClient);
  useAppFocus();
  return (
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <SessionProvider>
          <CartProvider>
            <CartSyncProvider>
              <RootStack />
            </CartSyncProvider>
          </CartProvider>
        </SessionProvider>
      </LocaleProvider>
    </QueryClientProvider>
  );
}
