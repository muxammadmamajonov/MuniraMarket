import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { cartItemCount, cartTotal } from '@/lib/cart';
import { useCart } from '@/state/cart';
import { RADIUS, SPACE } from '@/theme';
import { Icon } from './icon';

const HEIGHT = 56;
/** From the bar to the tab bar, or to the bottom of a screen without one. */
const GAP = SPACE.sm;

/** What the cart holds that can be ordered now. */
function useCartSummary() {
  const { cart } = useCart();
  return { count: cartItemCount(cart), total: cartTotal(cart) };
}

/** Extra space at the end of a list so that its last row can be scrolled clear of the cart bar. */
export function useCartBarSpace(): number {
  return useCartSummary().count > 0 ? HEIGHT + GAP * 2 : 0;
}

/** The red pill of the cart: what it does on the left, the sum on the right. */
export function CartPill({
  title,
  onPress,
  floating = false,
}: {
  title: string;
  onPress: () => void;
  floating?: boolean;
}) {
  const palette = usePalette();
  const { price, message, t } = useFormat();
  const { count, total } = useCartSummary();
  return (
    <Pressable
      onPress={onPress}
      disabled={count === 0}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${message(t.cart.items, { count })}, ${price(total)}`}
      style={({ pressed }) => [
        styles.pill,
        floating && styles.floating,
        { backgroundColor: palette.brand, opacity: count === 0 ? 0.45 : pressed ? 0.9 : 1 },
      ]}
    >
      <View style={styles.icon}>
        <Icon name="cart" size={24} color={palette.onBrand} />
        <View style={[styles.badge, { backgroundColor: palette.onBrand }]}>
          <Text style={[styles.badgeText, { color: palette.brand }]} maxFontSizeMultiplier={1.2}>
            {count > 99 ? '99+' : count}
          </Text>
        </View>
      </View>
      <Text
        style={[styles.title, { color: palette.onBrand }]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.4}
      >
        {title}
      </Text>
      <Text
        style={[styles.total, { color: palette.onBrand }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        maxFontSizeMultiplier={1.4}
      >
        {price(total)}
      </Text>
    </Pressable>
  );
}

/**
 * The way to the cart from any screen with products, over the list and above the tab bar: shown as
 * soon as something is in the cart. The last child of a screen's root view.
 */
export function CartBar() {
  const { t } = useFormat();
  return <BottomCartPill title={t.cart.open} onPress={() => router.navigate('/cart')} />;
}

export function BottomCartPill({ title, onPress }: { title: string; onPress: () => void }) {
  const { bottom } = useSafeAreaInsets();
  if (useCartSummary().count === 0) return null;
  return (
    <Animated.View
      entering={FadeInDown.duration(200).reduceMotion(ReduceMotion.System)}
      exiting={FadeOutDown.duration(150).reduceMotion(ReduceMotion.System)}
      pointerEvents="box-none"
      style={[styles.dock, { bottom: Math.max(bottom, SPACE.sm) + GAP }]}
    >
      <CartPill title={title} onPress={onPress} floating />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: 'absolute',
    left: SPACE.lg,
    right: SPACE.lg,
  },
  pill: {
    minHeight: HEIGHT,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    paddingHorizontal: SPACE.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
  },
  floating: {
    boxShadow: '0 6px 20px rgba(0, 0, 0, 0.22)',
  },
  icon: {
    width: 32,
    height: 32,
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  title: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
  },
  total: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
