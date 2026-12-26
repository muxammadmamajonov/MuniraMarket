import { Pressable, StyleSheet, Text, View } from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { useLocale } from '@/state/locale';
import { Icon } from './icon';

/**
 * "− qty +" control. `height` keeps it aligned with whatever it replaces (the round "+" button on
 * cards, the full-width button on the product page), so swapping the two never shifts layout.
 *
 * For VoiceOver and TalkBack it is one adjustable element ("Apples, 1,5 kg", swipe up or down to
 * change), not two nameless buttons and a number.
 */
export function QuantityStepper({
  name,
  quantity,
  max,
  onIncrement,
  onDecrement,
  height = 44,
  valueText,
}: {
  /** What is being counted, for screen readers. */
  name: string;
  quantity: number;
  max: number;
  onIncrement: () => void;
  onDecrement: () => void;
  height?: number;
  /** How the quantity reads, e.g. "1,5 kg". Default: the number. */
  valueText?: string;
}) {
  const palette = usePalette();
  const { t } = useLocale();
  const atMax = quantity >= max;
  return (
    <View
      style={[styles.row, { height, borderRadius: height / 2, backgroundColor: palette.brand }]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={name}
      // Always text: with only min / max / now, iOS reads the quantity as a percentage.
      accessibilityValue={{ min: 0, max, now: quantity, text: valueText ?? String(quantity) }}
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
        style={({ pressed }) => [styles.button, { width: height, opacity: pressed ? 0.6 : 1 }]}
      >
        <Icon name="minus" size={18} color={palette.onBrand} />
      </Pressable>
      <Text
        style={[styles.value, { color: palette.onBrand }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {valueText ?? quantity}
      </Text>
      <Pressable
        onPress={onIncrement}
        disabled={atMax}
        hitSlop={8}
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
    borderCurve: 'continuous',
    // No `overflow: hidden`: it would also cut off the buttons' hitSlop, leaving 40pt targets.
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
