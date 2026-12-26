import { Pressable, StyleSheet, Text } from 'react-native';

import { Icon } from '@/components/icon';
import { usePalette } from '@/hooks/use-palette';
import { RADIUS } from '@/theme';

/** Filter chip (subcategory, "in stock only"). */
export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const palette = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? palette.brand : palette.surface,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      {selected && <Icon name="check" size={14} color={palette.onBrand} />}
      <Text
        style={[styles.label, { color: selected ? palette.onBrand : palette.text }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
});
