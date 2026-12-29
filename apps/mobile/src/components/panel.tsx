import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { RADIUS, SPACE } from '@/theme';

/** A titled block of a longer screen (checkout, order). */
export function Panel({
  title,
  children,
  tone = 'surface',
}: {
  title?: string;
  children: ReactNode;
  tone?: 'surface' | 'brand';
}) {
  const palette = usePalette();
  return (
    <View
      style={[
        styles.panel,
        { backgroundColor: tone === 'brand' ? palette.brandSoft : palette.surface },
      ]}
    >
      {title !== undefined && (
        <Text style={[styles.title, { color: palette.text }]} accessibilityRole="header">
          {title}
        </Text>
      )}
      {children}
    </View>
  );
}

/** Label on the left, value on the right; both wrap. */
export function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  const palette = usePalette();
  if (value === null || value === undefined || value === '') return null;
  return (
    <View style={styles.fact} accessible>
      <Text style={[styles.factLabel, { color: palette.textMuted }]}>{label}</Text>
      <Text style={[styles.factValue, { color: palette.text }]} selectable>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    padding: SPACE.lg,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    gap: SPACE.md,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  fact: {
    flexDirection: 'row',
    gap: SPACE.md,
  },
  factLabel: {
    width: 96,
    fontSize: 15,
    lineHeight: 21,
  },
  factValue: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
  },
});
