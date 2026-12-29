import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePalette } from '@/hooks/use-palette';
import { useLocale } from '@/state/locale';
import { RADIUS, SPACE } from '@/theme';
import { Choice } from './choice';

/** Asks for one of a few options at the bottom of the screen. */
export function OptionsSheet<T extends string>({
  visible,
  title,
  options,
  value,
  onChange,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  onClose: () => void;
}) {
  const palette = usePalette();
  const { t } = useLocale();
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t.cart.cancel}
      />
      <View
        accessibilityViewIsModal
        style={[
          styles.sheet,
          { backgroundColor: palette.background, paddingBottom: Math.max(bottom, SPACE.lg) },
        ]}
      >
        <Text style={[styles.title, { color: palette.text }]} accessibilityRole="header">
          {title}
        </Text>
        <ScrollView
          bounces={false}
          accessibilityRole="radiogroup"
          contentContainerStyle={styles.options}
        >
          {options.map((option) => (
            <Choice
              key={option.value}
              title={option.label}
              selected={option.value === value}
              onPress={() => {
                onChange(option.value);
                onClose();
              }}
            />
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  sheet: {
    maxHeight: '80%',
    marginTop: -RADIUS.lg,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    borderCurve: 'continuous',
    paddingTop: SPACE.xl,
    paddingHorizontal: SPACE.lg,
    gap: SPACE.md,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  options: {
    gap: SPACE.sm,
  },
});
