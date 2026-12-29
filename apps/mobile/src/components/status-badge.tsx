import type { OrderStatus } from '@muniramarket/contracts';
import { StyleSheet, Text, View } from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { useLocale } from '@/state/locale';
import { RADIUS } from '@/theme';

export function StatusBadge({ status }: { status: OrderStatus }) {
  const palette = usePalette();
  const { t } = useLocale();
  const color =
    status === 'DELIVERED'
      ? palette.success
      : status === 'CANCELLED'
        ? palette.textMuted
        : palette.brandText;
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text style={[styles.text, { color }]}>{t.orders.status[status]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  text: { fontSize: 13, fontWeight: '700' },
});
