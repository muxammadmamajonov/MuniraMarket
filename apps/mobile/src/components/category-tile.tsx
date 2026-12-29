import type { CategoryNode } from '@muniramarket/contracts';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';

import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { TINTS, type Tint } from '@/lib/category-tint';
import { imageSource } from '@/lib/images';
import { smallPhotoUrl } from '@/lib/origin';
import { RADIUS } from '@/theme';
import { Icon } from './icon';

/**
 * A category as a tile in its aisle's colour: the name at the top left, the picture whole in the
 * bottom right corner, under the name or, in a wide tile, beside it.
 */
export function CategoryTile({
  category,
  tint,
  width,
  height,
  wide = false,
}: {
  category: CategoryNode;
  tint: Tint;
  width: number;
  height: number;
  wide?: boolean;
}) {
  const palette = usePalette();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const { name } = useFormat();
  const title = name(category);
  const router = useRouter();
  const uri = imageSource(category.image_url);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const narrow = width < 130;
  // A plain Pressable, not `Link asChild`: the Slot drops a style function, and with it the width.
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={title}
      onPress={() => router.push({ pathname: '/category/[slug]', params: { slug: category.slug } })}
      style={({ pressed }) => [
        styles.tile,
        {
          width,
          height,
          backgroundColor: TINTS[tint][scheme],
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
      ]}
    >
      <Text
        style={[
          styles.name,
          narrow ? styles.nameNarrow : styles.nameWide,
          { color: palette.text },
          wide && styles.beside,
        ]}
        numberOfLines={3}
      >
        {title}
      </Text>
      <View style={wide ? styles.pictureBeside : styles.pictureBelow}>
        {uri === null || uri === failedUri ? (
          <View style={styles.placeholder}>
            <Icon name="basket" size={36} color={palette.tileGlyph} />
          </View>
        ) : (
          <Image
            source={{ uri: narrow ? smallPhotoUrl(uri) : uri }}
            style={styles.image}
            contentFit="contain"
            contentPosition="bottom right"
            transition={150}
            cachePolicy="memory-disk"
            recyclingKey={uri}
            onError={() => setFailedUri(uri)}
            accessibilityIgnoresInvertColors
          />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: RADIUS.lg + 2,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  name: {
    paddingTop: 10,
    paddingHorizontal: 12,
    fontWeight: '600',
    letterSpacing: -0.15,
    zIndex: 1,
  },
  nameNarrow: {
    fontSize: 13,
    lineHeight: 17,
    paddingHorizontal: 11,
  },
  nameWide: {
    fontSize: 15,
    lineHeight: 20,
  },
  beside: {
    maxWidth: '47%',
    paddingRight: 0,
  },
  pictureBelow: {
    flex: 1,
    minHeight: 0,
    paddingTop: 2,
  },
  pictureBeside: {
    position: 'absolute',
    top: 8,
    right: 0,
    bottom: 0,
    width: '62%',
  },
  image: {
    flex: 1,
  },
  placeholder: {
    flex: 1,
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    padding: 12,
  },
});
