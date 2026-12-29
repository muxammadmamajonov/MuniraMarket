import { useRef, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { SPACE } from '@/theme';

export interface RowEntry {
  key: string;
  node: ReactNode;
  selected: boolean;
}

/** A sideways row that brings its selected entry into sight, also when the screen opens on it. */
export function FollowRow({
  entries,
  lead,
  gap = SPACE.sm,
}: {
  entries: RowEntry[];
  /** Stands before the entries (filters). */
  lead?: ReactNode;
  gap?: number;
}) {
  const row = useRef<ComponentRef<typeof ScrollView>>(null);
  const shown = useRef<string | null>(null);

  const follow = (key: string, x: number) => {
    // The first time without a glide: the row simply opens there.
    row.current?.scrollTo({ x: Math.max(0, x - 72), animated: shown.current !== null });
    shown.current = key;
  };

  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.scroller}
      contentContainerStyle={[styles.content, { gap }]}
    >
      {lead}
      {entries.map((entry) => (
        <View
          key={entry.key}
          onLayout={({ nativeEvent }) => {
            if (entry.selected && shown.current !== entry.key) {
              follow(entry.key, nativeEvent.layout.x);
            }
          }}
        >
          {entry.node}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroller: { flexGrow: 0 },
  content: { paddingHorizontal: SPACE.lg, alignItems: 'center' },
});
