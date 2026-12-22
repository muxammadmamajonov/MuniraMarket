import { formatQuantity, isWeighed, maxSaleQuantity } from '@muniramarket/contracts';
import { Stack, router } from 'expo-router';
import * as Linking from 'expo-linking';
import { useEffect } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { PhotoTile } from '@/components/photo-tile';
import { QuantityStepper } from '@/components/quantity-stepper';
import { LoadingState, MessageState } from '@/components/screen-state';
import { useProduct } from '@/hooks/use-catalog';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import {
  cartItemCount,
  cartTotal,
  isLineAvailable,
  lineTotal,
  toCartProduct,
  type CartLine,
} from '@/lib/cart';
import { API_ORIGIN } from '@/lib/config';
import { websiteLocale } from '@/lib/locale';
import { useCart } from '@/state/cart';
import { RADIUS, SPACE } from '@/theme';

const THUMB = 76;

export function CartScreen() {
  const palette = usePalette();
  const { t, locale, price, message } = useFormat();
  const { cart, ready, dispatch } = useCart();

  const count = cartItemCount(cart);
  const total = cartTotal(cart);

  const confirmClear = () =>
    Alert.alert(t.cart.clearConfirmTitle, undefined, [
      { text: t.cart.cancel, style: 'cancel' },
      {
        text: t.cart.clearConfirm,
        style: 'destructive',
        onPress: () => dispatch({ type: 'clear' }),
      },
    ]);

  const openWebsiteCart = async () => {
    const url = `${API_ORIGIN}/${websiteLocale(locale)}/cart`;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(t.errors.openFailed, url);
    }
  };

  if (!ready) return <LoadingState />;

  return (
    <>
      <Stack.Screen
        options={{
          headerRight:
            cart.lines.length > 0
              ? () => (
                  <Pressable
                    onPress={confirmClear}
                    hitSlop={10}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.headerButton, { opacity: pressed ? 0.6 : 1 }]}
                  >
                    <Text
                      style={[styles.headerButtonText, { color: palette.brandText }]}
                      // Like the system's own bar buttons, it stops growing with the text size.
                      maxFontSizeMultiplier={1.2}
                    >
                      {t.cart.clear}
                    </Text>
                  </Pressable>
                )
              : undefined,
        }}
      />
      <FlatList
        data={cart.lines}
        keyExtractor={(line) => line.product.id}
        renderItem={({ item }) => <CartRow line={item} />}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: palette.background }}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => (
          <View style={[styles.separator, { backgroundColor: palette.border }]} />
        )}
        ListEmptyComponent={
          <MessageState
            icon="cart"
            title={t.cart.emptyTitle}
            text={t.cart.emptyHint}
            action={{ title: t.cart.goToCatalog, onPress: () => router.navigate('/catalog') }}
          />
        }
        ListFooterComponent={
          cart.lines.length > 0 ? (
            <View style={[styles.summary, { backgroundColor: palette.surface }]}>
              <View style={styles.totalRow}>
                <Text style={[styles.totalLabel, { color: palette.text }]}>
                  {t.cart.total}
                  <Text style={{ color: palette.textMuted }}>
                    {'  '}
                    {message(t.cart.items, { count })}
                  </Text>
                </Text>
                <Text
                  style={[styles.total, { color: palette.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.6}
                >
                  {price(total)}
                </Text>
              </View>
              <Text style={[styles.note, { color: palette.textMuted }]}>
                {t.cart.estimate} {t.cart.deliveryNote}
              </Text>
              <Button
                title={t.cart.order}
                icon="external"
                onPress={() => void openWebsiteCart()}
                disabled={count === 0}
                accessibilityHint={t.cart.orderNote}
              />
              <Text style={[styles.note, { color: palette.textMuted }]}>{t.cart.orderNote}</Text>
            </View>
          ) : undefined
        }
      />
    </>
  );
}

function CartRow({ line }: { line: CartLine }) {
  const palette = usePalette();
  const { t, locale, price, name, unit } = useFormat();
  const { dispatch } = useCart();
  const { product, quantity } = line;
  const available = isLineAvailable(line);
  const title = name(product);
  const { fontScale } = useWindowDimensions();

  const open = () => router.push({ pathname: '/product/[slug]', params: { slug: product.slug } });
  const remove = () => {
    const drop = () => dispatch({ type: 'remove', productId: product.id });
    if (!available) return drop();
    Alert.alert(title, undefined, [
      { text: t.cart.cancel, style: 'cancel' },
      { text: t.cart.remove, style: 'destructive', onPress: drop },
    ]);
  };

  // Re-read the product so the line's price and stock are current. A product that is gone (404)
  // is marked unavailable rather than silently removed.
  const fresh = useProduct(product.slug).data;
  useEffect(() => {
    if (fresh === undefined) return;
    dispatch(
      fresh === null
        ? { type: 'markUnavailable', productId: product.id }
        : { type: 'refresh', product: toCartProduct(fresh) },
    );
  }, [dispatch, fresh, product.id]);

  return (
    <View style={styles.row}>
      {/* The name beside it is the same link, so screen readers skip the photo. */}
      <Pressable
        onPress={open}
        accessible={false}
        style={({ pressed }) => [styles.thumb, { opacity: pressed ? 0.8 : 1 }]}
      >
        <PhotoTile url={product.image_url} size="sm" style={!available && styles.dimmed} />
      </Pressable>
      <View style={styles.rowBody}>
        <View style={styles.rowHeader}>
          <Pressable
            onPress={open}
            accessibilityRole="link"
            style={({ pressed }) => [styles.title, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Text style={[styles.name, { color: palette.text }]} numberOfLines={3}>
              {title}
            </Text>
            <Text style={[styles.unitPrice, { color: palette.textMuted }]}>
              {price(product.price_uzs)} / {unit(product.unit)}
            </Text>
          </Pressable>
          <Pressable
            onPress={remove}
            accessibilityRole="button"
            accessibilityLabel={`${t.cart.remove}: ${title}`}
            style={({ pressed }) => [styles.remove, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Icon name="trash" size={20} color={palette.textMuted} />
          </Pressable>
        </View>
        {available ? (
          <View style={styles.rowFooter}>
            {/* Wide enough for "10,5 kg" between the buttons, also with larger text. */}
            <View style={{ width: 140 + 50 * Math.max(0, Math.min(fontScale, 2) - 1) }}>
              <QuantityStepper
                name={title}
                quantity={quantity}
                max={maxSaleQuantity(product)}
                valueText={formatQuantity(quantity, isWeighed(product), locale)}
                height={40}
                onIncrement={() => dispatch({ type: 'increment', productId: product.id })}
                onDecrement={() => dispatch({ type: 'decrement', productId: product.id })}
              />
            </View>
            <Text style={[styles.lineTotal, { color: palette.text }]}>
              {price(lineTotal(line))}
            </Text>
          </View>
        ) : (
          <Text style={[styles.unavailable, { color: palette.danger }]}>{t.cart.unavailable}</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: SPACE.lg,
    flexGrow: 1,
  },
  headerButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: SPACE.xs,
  },
  headerButtonText: {
    fontSize: 17,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginVertical: SPACE.md,
    marginLeft: THUMB + SPACE.md,
  },
  row: {
    flexDirection: 'row',
    gap: SPACE.md,
  },
  thumb: {
    width: THUMB,
  },
  dimmed: {
    opacity: 0.5,
  },
  rowBody: {
    flex: 1,
    gap: 2,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  title: {
    flex: 1,
    minHeight: 44,
    gap: 2,
  },
  name: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '600',
  },
  unitPrice: {
    fontSize: 13,
  },
  rowFooter: {
    marginTop: SPACE.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // With large text the line total moves below the stepper instead of being cut.
    flexWrap: 'wrap',
    gap: SPACE.sm,
  },
  lineTotal: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  unavailable: {
    fontSize: 14,
    fontWeight: '600',
  },
  remove: {
    width: 44,
    height: 44,
    // The glyph lines up with the first text line and the right edge; the target stays 44pt.
    marginTop: -12,
    marginRight: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summary: {
    marginTop: SPACE.xl,
    padding: SPACE.lg,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    gap: SPACE.md,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    columnGap: SPACE.md,
  },
  totalLabel: {
    fontSize: 17,
    fontWeight: '700',
  },
  total: {
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    maxWidth: '100%',
  },
  note: {
    fontSize: 13,
    lineHeight: 18,
  },
});
