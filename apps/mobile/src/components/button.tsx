import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { RADIUS, TAP } from '@/theme';
import { Icon, type IconName } from './icon';

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  accessibilityHint,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
}) {
  const palette = usePalette();
  const primary = variant === 'primary';
  const foreground = primary ? palette.onBrand : palette.brandText;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      // Stays the same while loading, when the title itself is not shown.
      accessibilityLabel={title}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: primary ? palette.brand : palette.brandSoft,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <>
          {icon !== undefined && <Icon name={icon} size={20} color={foreground} />}
          <Text style={[styles.title, { color: foreground }]} numberOfLines={2}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TAP + 4,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingHorizontal: 20,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
});
