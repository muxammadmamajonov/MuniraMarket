import { Pressable, StyleSheet, Text, View } from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { RADIUS } from '@/theme';

/** One choice of a few, all in sight; the chosen one is raised. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const palette = usePalette();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[styles.track, { backgroundColor: palette.border }]}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            style={({ pressed }) => [
              styles.segment,
              selected && [styles.selected, { backgroundColor: palette.background }],
              { opacity: pressed && !selected ? 0.6 : 1 },
            ]}
          >
            <Text
              style={[
                styles.text,
                { color: selected ? palette.text : palette.textMuted },
                selected && styles.textSelected,
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: RADIUS.sm + 2,
    borderCurve: 'continuous',
    padding: 2,
    gap: 2,
  },
  segment: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 6,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: {
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.14)',
  },
  text: {
    fontSize: 14,
    fontWeight: '500',
  },
  textSelected: {
    fontWeight: '700',
  },
});
