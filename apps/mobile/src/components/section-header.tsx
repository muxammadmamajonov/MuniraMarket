import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { SPACE } from '@/theme';
import { Icon } from './icon';

/** A section's name with a link to all of it. */
export function SectionHeader({ title, href }: { title: string; href: Href }) {
  const palette = usePalette();
  const { t } = useFormat();
  return (
    <View style={styles.sectionHeader}>
      <Text
        style={[styles.sectionTitle, { color: palette.text }]}
        accessibilityRole="header"
        numberOfLines={2}
      >
        {title}
      </Text>
      <Pressable
        onPress={() => router.navigate(href)}
        hitSlop={8}
        accessibilityRole="link"
        accessibilityLabel={`${t.home.seeAll}: ${title}`}
        style={({ pressed }) => [styles.seeAll, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Text style={[styles.seeAllText, { color: palette.brandText }]}>{t.home.seeAll}</Text>
        <Icon name="chevronRight" size={14} color={palette.brandText} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    paddingHorizontal: SPACE.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.md,
  },
  sectionTitle: {
    fontSize: 21,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.4,
    flexShrink: 1,
  },
  seeAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 32,
  },
  seeAllText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
