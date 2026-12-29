import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useDeliveryAddress } from '@/hooks/use-delivery';
import { usePalette } from '@/hooks/use-palette';
import { formatAddressLine } from '@/lib/address';
import { useLocale } from '@/state/locale';
import { RADIUS, SPACE, TAP } from '@/theme';
import { AddressMap } from './address-map';
import { Icon } from './icon';

/**
 * Where the order will go, at the top of the shop. With saved addresses it opens the list of them,
 * otherwise the map. The checkout starts from the address chosen here.
 */
export function DeliveryRow() {
  const palette = usePalette();
  const { t } = useLocale();
  const { ready, address, saved, choose } = useDeliveryAddress();
  const [mapOpen, setMapOpen] = useState(false);
  const line = address === null ? null : formatAddressLine(address, t.address);

  return (
    <>
      <Pressable
        onPress={() => (saved.length > 0 ? router.push('/delivery') : setMapOpen(true))}
        disabled={!ready}
        accessibilityRole="button"
        accessibilityLabel={
          line === null ? t.address.choosePrompt : `${t.address.heading}: ${line}`
        }
        style={({ pressed }) => [
          styles.row,
          { backgroundColor: palette.brandSoft, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <Icon name="pin" size={22} color={palette.brandText} />
        <View style={styles.text}>
          {line === null ? (
            <Text style={[styles.line, { color: palette.brandText }]}>
              {ready ? t.address.choosePrompt : ' '}
            </Text>
          ) : (
            <>
              <Text style={[styles.heading, { color: palette.textMuted }]}>
                {t.address.heading}
              </Text>
              <Text style={[styles.line, { color: palette.text }]} numberOfLines={1}>
                {line}
              </Text>
            </>
          )}
        </View>
        <Icon name="chevronRight" size={16} color={palette.brandText} />
      </Pressable>
      <AddressMap
        visible={mapOpen}
        address={address}
        onClose={() => setMapOpen(false)}
        onPick={(picked) => {
          void choose(picked);
          setMapOpen(false);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    marginHorizontal: SPACE.lg,
    minHeight: TAP + 8,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
  },
  text: { flex: 1, gap: 1 },
  heading: { fontSize: 12 },
  line: { fontSize: 15, fontWeight: '600' },
});
