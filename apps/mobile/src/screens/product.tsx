import {
  formatWeight,
  isWeighed,
  maxSaleQuantity,
  quickWeights,
  type ProductDetail,
} from '@muniramarket/contracts';
import { Link, Stack, router } from 'expo-router';
import { useEffect } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { CartPill } from '@/components/cart-bar';
import { Icon } from '@/components/icon';
import { PhotoTile } from '@/components/photo-tile';
import { QuickWeights } from '@/components/quick-weights';
import { QuantityStepper } from '@/components/quantity-stepper';
import { ErrorState, MessageState } from '@/components/screen-state';
import { ProductPageSkeleton } from '@/components/skeleton';
import { useProduct } from '@/hooks/use-catalog';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { cartItemCount, lineTotal, toCartProduct } from '@/lib/cart';
import { previousPrice, stockState } from '@/lib/catalog';
import { localizedDescription } from '@/lib/localize';
import { useCart } from '@/state/cart';
import { RADIUS, SPACE, TAP } from '@/theme';

export function ProductScreen({ slug }: { slug: string }) {
  const product = useProduct(slug);
  const { t } = useFormat();

  // `data` first: a failed background refetch sets `isError` too, and must not replace the page.
  if (product.data === undefined) {
    if (product.isError) return <ErrorState onRetry={() => void product.refetch()} />;
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" scrollEnabled={false}>
        <ProductPageSkeleton />
      </ScrollView>
    );
  }
  if (product.data === null) {
    return (
      <MessageState
        icon="basket"
        title={t.product.notFound}
        action={{ title: t.cart.goToCatalog, onPress: () => router.navigate('/catalog') }}
        announce
      />
    );
  }
  return <ProductView product={product.data} />;
}

function ProductView({ product }: { product: ProductDetail }) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const { t, locale, price, name, unit, message, lowStock } = useFormat();
  const { fontScale } = useWindowDimensions();
  const { cart, dispatch } = useCart();
  const line = cart.lines.find((entry) => entry.product.id === product.id);
  const quantity = line?.quantity ?? 0;
  const weights = product.in_stock ? quickWeights(product) : [];
  const old = previousPrice(product);
  const stock = stockState(product);
  const description = localizedDescription(product, locale);
  const title = name(product);
  const detailRow = useDetailRowStyle();

  // Keep a cart line's price and stock in step with what this page shows.
  useEffect(() => {
    dispatch({ type: 'refresh', product: toCartProduct(product) });
  }, [dispatch, product]);

  const add = () => {
    dispatch({ type: 'add', product: toCartProduct(product) });
    // The button is replaced by the stepper, so say what happened.
    AccessibilityInfo.announceForAccessibility(t.feedback.addedToCart);
  };
  const setWeight = (grams: number) => {
    if (line === undefined) add();
    dispatch({ type: 'setQuantity', productId: product.id, quantity: grams });
  };

  const stockText =
    stock.kind === 'out'
      ? t.product.outOfStock
      : stock.kind === 'low'
        ? lowStock(stock)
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
            <Pressable accessibilityRole="link" style={detailRow.row}>
              <Text style={[styles.detailLabel, { color: palette.textMuted }]}>
                {t.product.category}
              </Text>
              <Text
                style={[detailRow.value, styles.link, { color: palette.brandText }]}
                numberOfLines={2}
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
        {weights.length > 0 && (
          <QuickWeights weights={weights} selected={quantity} onSelect={setWeight} />
        )}
        {line !== undefined ? (
          <View style={[styles.inCart, fontScale > 1.5 && styles.inCartStacked]}>
            <View style={fontScale > 1.5 ? undefined : styles.stepper}>
              <QuantityStepper
                name={title}
                quantity={quantity}
                max={maxSaleQuantity(product)}
                height={TAP + 4}
                valueText={
                  isWeighed(product)
                    ? formatWeight(quantity, locale)
                    : `${quantity} ${unit(product.unit)}`
                }
                onIncrement={() => dispatch({ type: 'increment', productId: product.id })}
                onDecrement={() => dispatch({ type: 'decrement', productId: product.id })}
              />
            </View>
            <Text
              style={[styles.lineTotal, { color: palette.text }]}
              accessibilityLabel={`${t.cart.total}: ${price(lineTotal(line))}`}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
            >
              {price(lineTotal(line))}
            </Text>
          </View>
        ) : (
          <Button
            title={product.in_stock ? t.product.addToCart : t.product.outOfStock}
            icon={product.in_stock ? 'cart' : undefined}
            disabled={!product.in_stock}
            onPress={add}
          />
        )}
        {cartItemCount(cart) > 0 && (
          <CartPill title={t.cart.open} onPress={() => router.navigate('/cart')} />
        )}
      </View>
    </View>
  );
}

/** Label and value side by side; one above the other when the text is too large for that. */
function useDetailRowStyle() {
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.5;
  return {
    row: stacked ? styles.detailRowStacked : styles.detailRow,
    value: stacked ? styles.detailValueStacked : styles.detailValue,
  };
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const palette = usePalette();
  const detailRow = useDetailRowStyle();
  return (
    <View style={detailRow.row} accessible>
      <Text style={[styles.detailLabel, { color: palette.textMuted }]}>{label}</Text>
      <Text style={[detailRow.value, { color: palette.text }]} numberOfLines={2} selectable>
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
  detailRowStacked: {
    minHeight: TAP,
    justifyContent: 'center',
    gap: SPACE.xs,
    paddingVertical: SPACE.sm,
  },
  detailLabel: {
    fontSize: 15,
    flexShrink: 0,
  },
  detailValue: {
    flex: 1,
    fontSize: 15,
    textAlign: 'right',
  },
  detailValueStacked: {
    fontSize: 15,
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
    gap: SPACE.md,
  },
  inCart: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
  },
  inCartStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: SPACE.sm,
  },
  stepper: {
    flex: 1,
  },
  lineTotal: {
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
});
