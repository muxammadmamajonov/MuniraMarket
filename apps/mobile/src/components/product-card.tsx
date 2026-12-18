import type { ProductSummary } from '@muniramarket/contracts';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { previousPrice, stockState } from '@/lib/catalog';
import { SPACE } from '@/theme';
import { CardCartControl } from './add-to-cart';
import { PhotoTile } from './photo-tile';

/** Line height of the product name; the name box always reserves two lines. */
const NAME_LINE = 18;

/**
 * Grocery card: photo on a soft tile with the cart control, then price (bold, first), a two-line
 * name and the unit / stock line. Fixed heights everywhere so lists never jump.
 */
export function ProductCard({ product, width }: { product: ProductSummary; width?: number }) {
  const palette = usePalette();
  const { t, price, name, unit, message } = useFormat();
  const old = previousPrice(product);
  const stock = stockState(product);
  const title = name(product);
  const router = useRouter();

  const stockLine =
    stock.kind === 'out'
      ? t.product.outOfStock
      : stock.kind === 'low'
        ? message(t.product.lowStock, { count: stock.count })
        : `1 ${unit(product.unit)}`;

  return (
    <View style={[styles.card, width === undefined ? styles.flex : { width }]}>
      {/* A plain Pressable, not `Link asChild`: the Slot drops a style function, so the pressed
          feedback (and any size set there) would be lost. */}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${title}, ${price(product.price_uzs)}`}
        onPress={() => router.push({ pathname: '/product/[slug]', params: { slug: product.slug } })}
        style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
      >
        <PhotoTile url={product.image_url} style={!product.in_stock && styles.dimmed} />
        <View style={styles.body}>
          <View style={styles.priceRow}>
            <Text
              style={[styles.price, { color: old !== null ? palette.brandText : palette.text }]}
              numberOfLines={1}
            >
              {price(product.price_uzs)}
            </Text>
            {old !== null && (
              <Text style={[styles.old, { color: palette.textMuted }]} numberOfLines={1}>
                {price(old)}
              </Text>
            )}
          </View>
          <Text style={[styles.name, { color: palette.text }]} numberOfLines={2}>
            {title}
          </Text>
          <Text
            style={[
              styles.meta,
              {
                color:
                  stock.kind === 'out'
                    ? palette.danger
                    : stock.kind === 'low'
                      ? palette.warning
                      : palette.textMuted,
              },
            ]}
            numberOfLines={1}
          >
            {stockLine}
          </Text>
        </View>
      </Pressable>
      {/* Outside the link so pressing it never opens the product. */}
      <View style={styles.control}>
        <CardCartControl product={product} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'relative',
  },
  flex: {
    flex: 1,
  },
  dimmed: {
    opacity: 0.55,
  },
  control: {
    // Same box as the square photo (as tall as the card is wide); the control sits at its bottom.
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    aspectRatio: 1,
    justifyContent: 'flex-end',
    padding: SPACE.sm,
    pointerEvents: 'box-none',
  },
  body: {
    paddingTop: SPACE.sm,
    gap: 2,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  price: {
    fontSize: 17,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  old: {
    fontSize: 12,
    textDecorationLine: 'line-through',
    flexShrink: 1,
  },
  name: {
    fontSize: 14,
    lineHeight: NAME_LINE,
    minHeight: NAME_LINE * 2,
  },
  meta: {
    fontSize: 12,
    lineHeight: 16,
  },
});
