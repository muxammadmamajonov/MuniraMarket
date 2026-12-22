import { formatWeight } from '@muniramarket/contracts';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { RADIUS, SPACE } from '@/theme';

/**
 * One-tap weights for goods sold by the kilogram. Up to five equal buttons share one row on a
 * 375pt screen; accessibility text sizes wrap to a second row.
 */
export function QuickWeights({
  weights,
  selected,
  onSelect,
}: {
  /** Grams. */
  weights: readonly number[];
  /** Grams in the cart, 0 when the product is not there. */
  selected: number;
  onSelect: (grams: number) => void;
}) {
  const palette = usePalette();
  const { locale } = useFormat();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={styles.row}>
      {weights.map((grams) => {
        const active = grams === selected;
        return (
          <Pressable
            key={grams}
            onPress={() => onSelect(grams)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.weight,
              {
                minWidth: 44 * Math.max(1, fontScale),
                backgroundColor: active ? palette.brand : palette.surface,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text
              style={[styles.label, { color: active ? palette.onBrand : palette.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {formatWeight(grams, locale)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE.sm,
  },
  weight: {
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 44,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACE.xs,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
