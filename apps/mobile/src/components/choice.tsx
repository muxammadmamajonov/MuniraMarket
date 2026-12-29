import { Pressable, StyleSheet, Text, View } from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { RADIUS, SPACE, TAP } from '@/theme';
import { Icon, type IconName } from './icon';

/** One of several options, one under the other; the chosen one is framed and ticked. */
export function Choice({
  title,
  text,
  icon,
  selected,
  onPress,
}: {
  title: string;
  text?: string;
  icon?: IconName;
  selected: boolean;
  onPress: () => void;
}) {
  const palette = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [
        styles.choice,
        {
          borderColor: selected ? palette.brandText : palette.border,
          backgroundColor: palette.background,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      {icon !== undefined && <Icon name={icon} size={22} color={palette.brandText} />}
      <View style={styles.body}>
        <Text style={[styles.title, { color: palette.text }]}>{title}</Text>
        {text !== undefined && text !== '' && text !== title && (
          <Text style={[styles.text, { color: palette.textMuted }]}>{text}</Text>
        )}
      </View>
      {selected && <Icon name="check" size={20} color={palette.brandText} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  choice: {
    minHeight: TAP + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
  },
  body: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: '600' },
  text: { fontSize: 14, lineHeight: 19 },
});
