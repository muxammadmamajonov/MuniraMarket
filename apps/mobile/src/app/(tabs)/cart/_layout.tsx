import { Stack } from 'expo-router';

import { usePalette } from '@/hooks/use-palette';
import { useLocale } from '@/state/locale';

export default function CartLayout() {
  const palette = usePalette();
  const { t } = useLocale();
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerTintColor: palette.brandText,
        headerTitleStyle: { color: palette.text },
        contentStyle: { backgroundColor: palette.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: t.cart.title, headerLargeTitleEnabled: true }} />
    </Stack>
  );
}
