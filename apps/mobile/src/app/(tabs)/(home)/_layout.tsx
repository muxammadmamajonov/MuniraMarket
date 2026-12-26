import { Stack } from 'expo-router';

import { usePalette } from '@/hooks/use-palette';

export default function HomeLayout() {
  const palette = usePalette();
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerTintColor: palette.brandText,
        headerTitleStyle: { color: palette.text },
        contentStyle: { backgroundColor: palette.background },
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          title: 'MuniraMarket',
          headerTitleStyle: { color: palette.brandText, fontWeight: '800' },
        }}
      />
    </Stack>
  );
}
