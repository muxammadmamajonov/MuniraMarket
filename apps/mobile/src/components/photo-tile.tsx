import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { imageSource } from '@/lib/images';
import { RADIUS } from '@/theme';
import { Icon } from './icon';

/**
 * Square photo on a soft tile. The box has a fixed aspect ratio, so nothing moves while the image
 * loads; products without a photo, or whose photo fails to load, show a basket glyph instead.
 */
export function PhotoTile({
  url,
  size = 'md',
  style,
  children,
}: {
  url: string | null | undefined;
  size?: 'sm' | 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  const palette = usePalette();
  const uri = imageSource(url);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const glyph = size === 'lg' ? 72 : size === 'md' ? 40 : 24;
  return (
    <View style={[styles.tile, { backgroundColor: palette.tile }, style]}>
      {uri === null || uri === failedUri ? (
        <View style={styles.placeholder}>
          <Icon name="basket" size={glyph} color={palette.tileGlyph} />
        </View>
      ) : (
        <Image
          source={{ uri }}
          style={styles.image}
          contentFit="contain"
          transition={150}
          cachePolicy="memory-disk"
          recyclingKey={uri}
          priority={size === 'lg' ? 'high' : 'normal'}
          onError={() => setFailedUri(uri)}
          accessibilityIgnoresInvertColors
        />
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    aspectRatio: 1,
    width: '100%',
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    borderCurve: 'continuous',
  },
  image: {
    position: 'absolute',
    top: '8%',
    left: '8%',
    right: '8%',
    bottom: '8%',
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
