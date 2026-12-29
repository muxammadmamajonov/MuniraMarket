import type { ReactNode, Ref } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { RADIUS, SPACE, TAP } from '@/theme';

/** A labelled text field with its error below. */
export function TextField({
  label,
  hint,
  error,
  prefix,
  ref,
  multiline = false,
  ...input
}: {
  label: string;
  /** Shown after the label, e.g. "optional". */
  hint?: string;
  error?: string | null;
  /** Fixed text before the input (the country code). */
  prefix?: ReactNode;
  ref?: Ref<TextInputInstance>;
} & Omit<TextInputProps, 'style'>) {
  const palette = usePalette();
  const invalid = error !== null && error !== undefined;
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: palette.text }]}>
        {label}
        {hint !== undefined && <Text style={{ color: palette.textMuted }}> ({hint})</Text>}
      </Text>
      <View
        style={[
          styles.box,
          {
            backgroundColor: palette.background,
            borderColor: invalid ? palette.danger : palette.border,
          },
        ]}
      >
        {prefix !== undefined && (
          <Text style={[styles.prefix, { color: palette.textMuted }]}>{prefix}</Text>
        )}
        <TextInput
          {...input}
          ref={ref}
          multiline={multiline}
          accessibilityLabel={label}
          accessibilityHint={error ?? undefined}
          placeholderTextColor={palette.textMuted}
          style={[styles.input, multiline && styles.multiline, { color: palette.text }]}
        />
      </View>
      {invalid && (
        <Text style={[styles.error, { color: palette.danger }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    paddingHorizontal: SPACE.md,
  },
  prefix: {
    fontSize: 16,
    marginRight: SPACE.sm,
  },
  input: {
    flex: 1,
    minHeight: TAP,
    fontSize: 16,
    paddingVertical: SPACE.sm,
  },
  multiline: {
    minHeight: 88,
    textAlignVertical: 'top',
    paddingTop: SPACE.md,
  },
  error: {
    fontSize: 13,
    lineHeight: 18,
  },
});
