import type { ProductDetail } from '@muniramarket/contracts';
import { Link, Stack } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { PhotoTile } from '@/components/photo-tile';
import { QuantityStepper } from '@/components/quantity-stepper';
import { ErrorState, LoadingState, MessageState } from '@/components/screen-state';
import { useProduct } from '@/hooks/use-catalog';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { quantityOf, toCartProduct } from '@/lib/cart';
import { maxQuantityFor, previousPrice, stockState } from '@/lib/catalog';
import { localizedDescription } from '@/lib/localize';
import { useCart } from '@/state/cart';
import { RADIUS, SPACE, TAP } from '@/theme';

export function ProductScreen({ slug }: { slug: string }) {
  const product = useProduct(slug);
  const { t } = useFormat();

  if (product.isPending) return <LoadingState />;
  if (product.isError) return <ErrorState onRetry={() => void product.refetch()} />;
  if (product.data === null) return <MessageState icon="basket" title={t.product.notFound} />;
  return <ProductView product={product.data} />;
}

function ProductView({ product }: { product: ProductDetail }) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const { t, locale, price, name, unit, message } = useFormat();
  const { cart, dispatch } = useCart();
  const quantity = quantityOf(cart, product.id);
  const old = previousPrice(product);
  const stock = stockState(product);
  const description = localizedDescription(product, locale);
  const title = name(product);

  // Keep a cart line's price and stock in step with what this page shows.
  useEffect(() => {
    dispatch({ type: 'refresh', product: toCartProduct(product) });
  }, [dispatch, product]);

  const stockText =
    stock.kind === 'out'
      ? t.product.outOfStock
      : stock.kind === 'low'
        ? message(t.product.lowStock, { count: stock.count })
        : t.product.inStock;
  const stockColor =
    stock.kind === 'out'
      ? palette.danger
      : stock.kind === 'low'
        ? palette.warning
        : palette.success;

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ title: '' }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <PhotoTile url={product.image_url} size="lg" style={styles.photo} />
        <View style={styles.info}>
          <View style={styles.priceRow}>
            <Text
              style={[styles.price, { color: old !== null ? palette.brandText : palette.text }]}
              accessibilityLabel={price(product.price_uzs)}
            >
              {price(product.price_uzs)}
            </Text>
            {old !== null && (
              <Text
                style={[styles.old, { color: palette.textMuted }]}
                accessibilityLabel={message(t.product.previousPrice, { price: price(old) })}
              >
                {price(old)}
              </Text>
            )}
          </View>
          <Text style={[styles.perUnit, { color: palette.textMuted }]}>
            {message(t.product.per, { unit: unit(product.unit) })}
          </Text>
          <Text style={[styles.title, { color: palette.text }]} accessibilityRole="header">
            {title}
          </Text>
          <View style={[styles.stock, { backgroundColor: palette.surface }]}>
            <View style={[styles.dot, { backgroundColor: stockColor }]} />
            <Text style={[styles.stockText, { color: palette.text }]}>{stockText}</Text>
          </View>
        </View>

        <View style={[styles.details, { backgroundColor: palette.surface }]}>
          <Link
            href={{ pathname: '/category/[slug]', params: { slug: product.category.slug } }}
            asChild
          >
            <Pressable accessibilityRole="link" style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: palette.textMuted }]}>
                {t.product.category}
              </Text>
              <Text
                style={[styles.detailValue, styles.link, { color: palette.brandText }]}
                numberOfLines={1}
              >
                {name(product.category)}
              </Text>
              <Icon name="chevronRight" size={14} color={palette.brandText} />
            </Pressable>
          </Link>
          {product.brand !== null && product.brand.trim() !== '' && (
            <DetailRow label={t.product.brand} value={product.brand} />
          )}
          <DetailRow label={t.product.sku} value={product.sku} />
        </View>

        {description !== null && (
          <View style={styles.description}>
            <Text style={[styles.sectionTitle, { color: palette.text }]} accessibilityRole="header">
              {t.product.description}
            </Text>
            <Text style={[styles.body, { color: palette.text }]}>{description}</Text>
          </View>
        )}
      </ScrollView>

      <View
        style={[
          styles.bar,
          {
            paddingBottom: Math.max(insets.bottom, SPACE.md),
            backgroundColor: palette.background,
            borderTopColor: palette.border,
          },
        ]}
      >
        {quantity > 0 ? (
          <QuantityStepper
            quantity={quantity}
            max={maxQuantityFor(product)}
            height={TAP + 4}
            label={unit(product.unit)}
            onIncrement={() => dispatch({ type: 'increment', productId: product.id })}
            onDecrement={() => dispatch({ type: 'decrement', productId: product.id })}
          />
        ) : (
          <Button
            title={product.in_stock ? t.product.addToCart : t.product.outOfStock}
            icon={product.in_stock ? 'cart' : undefined}
            disabled={!product.in_stock}
            onPress={() => dispatch({ type: 'add', product: toCartProduct(product) })}
          />
        )}
      </View>
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const palette = usePalette();
  return (
    <View style={styles.detailRow} accessible>
      <Text style={[styles.detailLabel, { color: palette.textMuted }]}>{label}</Text>
      <Text style={[styles.detailValue, { color: palette.text }]} numberOfLines={2} selectable>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: SPACE.lg,
    gap: SPACE.lg,
    paddingBottom: SPACE.xxl,
  },
  photo: {
    borderRadius: RADIUS.lg,
  },
  info: {
    gap: SPACE.xs,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: SPACE.sm,
    flexWrap: 'wrap',
  },
  price: {
    fontSize: 28,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  old: {
    fontSize: 17,
    textDecorationLine: 'line-through',
  },
  perUnit: {
    fontSize: 14,
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    marginTop: SPACE.sm,
  },
  stock: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingHorizontal: SPACE.md,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    marginTop: SPACE.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  stockText: {
    fontSize: 14,
    fontWeight: '600',
  },
  details: {
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.xs,
  },
  detailRow: {
    minHeight: TAP,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
  },
  detailLabel: {
    fontSize: 15,
    width: 110,
  },
  detailValue: {
    flex: 1,
    fontSize: 15,
    textAlign: 'right',
  },
  link: {
    fontWeight: '600',
  },
  description: {
    gap: SPACE.sm,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  body: {
    fontSize: 16,
    lineHeight: 23,
  },
  bar: {
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
