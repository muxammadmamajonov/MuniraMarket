import { Pressable, StyleSheet, Text } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { usePalette } from '@/hooks/use-palette';
import { RADIUS } from '@/theme';

/** Filter chip (subcategory, order, "in stock only"). */
export function Chip({
  label,
  accessibilityLabel,
  icon,
  selected,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  icon?: IconName;
  selected: boolean;
  onPress: () => void;
}) {
  const palette = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? palette.brand : palette.surface,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      {icon !== undefined && !selected && <Icon name={icon} size={16} color={palette.text} />}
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
