import type { CategoryNode } from '@muniramarket/contracts';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { imageSource } from '@/lib/images';
import { smallPhotoUrl } from '@/lib/origin';
import { RADIUS } from '@/theme';
import { FollowRow } from './follow-row';
import { Icon } from './icon';

/** All aisles in one row, to change over without going back to the catalog. */
export function CategoryRail({
  categories,
  active,
  onSelect,
}: {
  categories: readonly CategoryNode[];
  active?: string | undefined;
  onSelect: (category: CategoryNode) => void;
}) {
  return (
    <FollowRow
      gap={10}
      entries={categories.map((category) => ({
        key: category.id,
        selected: category.slug === active,
        node: (
          <RailTile
            category={category}
            selected={category.slug === active}
            onPress={() => onSelect(category)}
          />
        ),
      }))}
    />
  );
}

function RailTile({
  category,
  selected,
  onPress,
}: {
  category: CategoryNode;
  selected: boolean;
  onPress: () => void;
}) {
  const palette = usePalette();
  const { name } = useFormat();
  const uri = imageSource(category.image_url);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={name(category)}
      style={({ pressed }) => [styles.tile, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View
        style={[
          styles.picture,
          {
            backgroundColor: palette.surface,
            borderColor: selected ? palette.brandText : 'transparent',
          },
        ]}
      >
        {uri === null ? (
          <Icon name="basket" size={24} color={palette.tileGlyph} />
        ) : (
          <Image
            source={{ uri: smallPhotoUrl(uri) }}
            style={styles.image}
            contentFit="contain"
            cachePolicy="memory-disk"
            accessibilityIgnoresInvertColors
          />
        )}
      </View>
      <Text
        style={[
          styles.name,
          { color: selected ? palette.brandText : palette.text },
          selected && styles.nameSelected,
        ]}
        numberOfLines={2}
        maxFontSizeMultiplier={1.3}
      >
        {name(category)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: 76,
    minHeight: 104,
    gap: 6,
    alignItems: 'center',
  },
  picture: {
    width: 68,
    height: 68,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    borderWidth: 2,
    padding: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  name: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
  nameSelected: {
    fontWeight: '700',
  },
});
