import type { CategoryNode } from '@muniramarket/contracts';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, useWindowDimensions } from 'react-native';

import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { SPACE } from '@/theme';
import { PhotoTile } from './photo-tile';

const NAME_LINE = 16;

/** Category picture on a soft tile with the name below (two lines reserved, three at most). */
export function CategoryTile({ category, width }: { category: CategoryNode; width: number }) {
  const palette = usePalette();
  const { name } = useFormat();
  const title = name(category);
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  // A plain Pressable, not `Link asChild`: the Slot drops a style function, and with it the width.
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={title}
      onPress={() => router.push({ pathname: '/category/[slug]', params: { slug: category.slug } })}
      style={({ pressed }) => [styles.tile, { width, opacity: pressed ? 0.8 : 1 }]}
    >
      <PhotoTile url={category.image_url} size="sm" />
      <Text
        style={[styles.name, { color: palette.text, minHeight: NAME_LINE * 2 * fontScale }]}
        numberOfLines={3}
      >
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    gap: SPACE.xs + 2,
  },
  name: {
    fontSize: 13,
    lineHeight: NAME_LINE,
    fontWeight: '600',
    textAlign: 'center',
  },
});
