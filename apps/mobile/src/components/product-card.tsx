import type { ProductSummary } from '@muniramarket/contracts';
import { useRouter } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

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
 * name and the unit / stock line. Fixed heights everywhere so lists never jump. Memoised: a list
 * re-renders its rows whenever a page is appended.
 */
export const ProductCard = memo(function ProductCard({
  product,
  width,
}: {
  product: ProductSummary;
  width?: number;
}) {
  const palette = usePalette();
  const { t, price, name, unit, message, lowStock } = useFormat();
  const old = previousPrice(product);
  const stock = stockState(product);
  const title = name(product);
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const largeText = fontScale > 1.5;

  const stockLine =
    stock.kind === 'out'
      ? t.product.outOfStock
      : stock.kind === 'low'
        ? lowStock(stock)
        : `1 ${unit(product.unit)}`;

  return (
    <View style={[styles.card, width === undefined ? styles.flex : { width }]}>
      {/* A plain Pressable, not `Link asChild`: the Slot drops a style function, so the pressed
          feedback (and any size set there) would be lost. */}
      <Pressable
        accessibilityRole="link"
        // The label replaces the texts below, so it has to carry the old price and the stock too.
        accessibilityLabel={[
          title,
          price(product.price_uzs),
          old === null ? null : message(t.product.previousPrice, { price: price(old) }),
          stockLine,
        ]
          .filter((part) => part !== null)
          .join(', ')}
        onPress={() => router.push({ pathname: '/product/[slug]', params: { slug: product.slug } })}
        style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
      >
        <PhotoTile url={product.image_url} style={!product.in_stock && styles.dimmed} />
        <View style={styles.body}>
          <View style={styles.priceRow}>
            <Text
              style={[styles.price, { color: old !== null ? palette.brandText : palette.text }]}
              numberOfLines={1}
              // A cut price is a wrong price: with large text it shrinks to fit instead.
              adjustsFontSizeToFit={fontScale > 1}
              minimumFontScale={0.6}
            >
              {price(product.price_uzs)}
            </Text>
            {old !== null && (
              <Text style={[styles.old, { color: palette.textMuted }]} numberOfLines={1}>
                {price(old)}
              </Text>
            )}
          </View>
          <Text
            // Accessibility text sizes: full name, no reserved line (cards stand one per row).
            style={[
              styles.name,
              { color: palette.text, minHeight: largeText ? undefined : NAME_LINE * 2 * fontScale },
            ]}
            numberOfLines={largeText ? 4 : 2}
          >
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
});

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
    // The old price moves to its own line when both do not fit.
    flexWrap: 'wrap',
    columnGap: 6,
  },
  price: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    maxWidth: '100%',
  },
  old: {
    fontSize: 12,
    textDecorationLine: 'line-through',
    maxWidth: '100%',
  },
  name: {
    fontSize: 14,
    lineHeight: NAME_LINE,
  },
  meta: {
    fontSize: 12,
    lineHeight: 16,
  },
});
