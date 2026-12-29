import {
  formatQuantity,
  isWeighed,
  maxSaleQuantity,
  type ProductSummary,
} from '@muniramarket/contracts';
import { AccessibilityInfo, Pressable, StyleSheet } from 'react-native';

import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { quantityOf, toCartProduct } from '@/lib/cart';
import { useCart } from '@/state/cart';
import { Icon } from './icon';
import { QuantityStepper } from './quantity-stepper';

const SIZE = 40;

/**
 * Card control: a round "+" that turns into "− qty +" once the product is in the cart. Both sit in
 * the same absolutely positioned slot on the photo, so the card never changes size.
 */
export function CardCartControl({ product }: { product: ProductSummary }) {
  const palette = usePalette();
  const { t, locale, name } = useFormat();
  const { cart, dispatch } = useCart();
  const quantity = quantityOf(cart, product.id);

  if (!product.in_stock) return null;

  if (quantity === 0) {
    return (
      <Pressable
        onPress={() => {
          dispatch({ type: 'add', product: toCartProduct(product) });
          // The button is replaced by the stepper, so say what happened.
          AccessibilityInfo.announceForAccessibility(t.feedback.addedToCart);
        }}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`${t.product.addToCart}: ${name(product)}`}
        style={({ pressed }) => [
          styles.plus,
          { backgroundColor: palette.brand, transform: [{ scale: pressed ? 0.92 : 1 }] },
        ]}
      >
        <Icon name="plus" size={20} color={palette.onBrand} />
      </Pressable>
    );
  }

  return (
    <QuantityStepper
      name={name(product)}
      quantity={quantity}
      max={maxSaleQuantity(product)}
      valueText={formatQuantity(quantity, isWeighed(product), locale)}
      height={SIZE}
      // `add` on an existing line also replaces its snapshot with the product shown here, so the
      // reducer clamps against the same stock as the stepper's `max` (the stored snapshot may be
      // older, e.g. from before a restock).
      onIncrement={() => dispatch({ type: 'add', product: toCartProduct(product) })}
      onDecrement={() => dispatch({ type: 'decrement', productId: product.id })}
    />
  );
}

const styles = StyleSheet.create({
  plus: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-end',
    boxShadow: '0 2px 6px rgba(0,0,0,0.18)',
  },
});
