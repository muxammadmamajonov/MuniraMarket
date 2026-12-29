import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { RADIUS, SPACE, TAP } from '@/theme';
import { Icon } from './icon';

/** Looks like a search field; opens the search screen, which owns the real input. */
export function SearchEntry() {
  const palette = usePalette();
  const { t } = useFormat();
  return (
    <Pressable
      onPress={() => router.push('/search')}
      accessibilityRole="search"
      accessibilityLabel={t.home.searchPlaceholder}
      style={({ pressed }) => [
        styles.search,
        { backgroundColor: palette.surface, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Icon name="search" size={20} color={palette.textMuted} />
      <Text style={[styles.searchText, { color: palette.textMuted }]}>
        {t.home.searchPlaceholder}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  search: {
    marginHorizontal: SPACE.lg,
    minHeight: TAP,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingHorizontal: SPACE.md,
  },
  searchText: {
    fontSize: 16,
    flexShrink: 1,
  },
});
