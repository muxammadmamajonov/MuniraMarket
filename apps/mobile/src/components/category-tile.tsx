import type { CategoryNode } from '@muniramarket/contracts';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { SPACE } from '@/theme';
import { PhotoTile } from './photo-tile';

/** Category picture on a soft tile with the name below (two lines reserved). */
export function CategoryTile({ category, width }: { category: CategoryNode; width: number }) {
  const palette = usePalette();
  const { name } = useFormat();
  const title = name(category);
  return (
    <Link href={{ pathname: '/category/[slug]', params: { slug: category.slug } }} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={title}
        style={({ pressed }) => [styles.tile, { width, opacity: pressed ? 0.8 : 1 }]}
      >
        <PhotoTile url={category.image_url} size="sm" />
        <Text style={[styles.name, { color: palette.text }]} numberOfLines={2}>
          {title}
        </Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  tile: {
    gap: SPACE.xs + 2,
  },
  name: {
    fontSize: 13,
    lineHeight: 16,
    minHeight: 32,
    fontWeight: '600',
    textAlign: 'center',
  },
});
