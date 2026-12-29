import { Pressable, StyleSheet } from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { useLocale } from '@/state/locale';
import { SPACE, TAP } from '@/theme';
import { Icon } from './icon';

/** Back to the start of a long list. The screen's root view positions it. */
export function ToTopButton({ bottom, onPress }: { bottom: number; onPress: () => void }) {
  const palette = usePalette();
  const { t } = useLocale();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.catalog.toTop}
      onPress={onPress}
      style={({ pressed }) => [
        styles.top,
        {
          bottom,
          backgroundColor: palette.background,
          borderColor: palette.border,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <Icon name="arrowUp" size={20} color={palette.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: {
    position: 'absolute',
    right: SPACE.lg,
    width: TAP,
    height: TAP,
    borderRadius: TAP / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 14px rgba(0, 0, 0, 0.16)',
  },
});
