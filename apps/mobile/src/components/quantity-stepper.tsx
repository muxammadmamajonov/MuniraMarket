import { Pressable, StyleSheet, Text, View } from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { useLocale } from '@/state/locale';
import { Icon } from './icon';

/**
 * "− qty +" control. `height` keeps it aligned with whatever it replaces (the round "+" button on
 * cards, the full-width button on the product page), so swapping the two never shifts layout.
 */
export function QuantityStepper({
  quantity,
  max,
  onIncrement,
  onDecrement,
  height = 44,
  label,
}: {
  quantity: number;
  max: number;
  onIncrement: () => void;
  onDecrement: () => void;
  height?: number;
  /** Text after the number, e.g. the unit ("2 kg"). */
  label?: string;
}) {
  const palette = usePalette();
  const { t } = useLocale();
  const atMax = quantity >= max;
  return (
    <View
      style={[styles.row, { height, borderRadius: height / 2, backgroundColor: palette.brand }]}
      accessibilityRole="adjustable"
      accessibilityValue={{ min: 0, max, now: quantity }}
      accessibilityActions={[
        { name: 'increment', label: t.product.increase },
        { name: 'decrement', label: t.product.decrease },
      ]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'increment' && !atMax) onIncrement();
        if (event.nativeEvent.actionName === 'decrement') onDecrement();
      }}
    >
      <Pressable
        onPress={onDecrement}
        hitSlop={8}
        accessibilityLabel={t.product.decrease}
        style={({ pressed }) => [styles.button, { width: height, opacity: pressed ? 0.6 : 1 }]}
      >
        <Icon name="minus" size={18} color={palette.onBrand} />
      </Pressable>
      <Text
        style={[styles.value, { color: palette.onBrand }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {label === undefined ? quantity : `${quantity} ${label}`}
      </Text>
      <Pressable
        onPress={onIncrement}
        disabled={atMax}
        hitSlop={8}
        accessibilityLabel={t.product.increase}
        style={({ pressed }) => [
          styles.button,
          { width: height, opacity: atMax ? 0.4 : pressed ? 0.6 : 1 },
        ]}
      >
        <Icon name="plus" size={18} color={palette.onBrand} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    borderCurve: 'continuous',
  },
  button: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    flex: 1,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
