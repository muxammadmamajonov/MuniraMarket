import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AddressMap } from '@/components/address-map';
import { Button } from '@/components/button';
import { Choice } from '@/components/choice';
import { useDeliveryAddress } from '@/hooks/use-delivery';
import { usePalette } from '@/hooks/use-palette';
import {
  formatAddressLine,
  sameAddress,
  savedAddressTitle,
  savedToAddress,
  type Address,
} from '@/lib/address';
import { addressIcon } from '@/lib/address-names';
import { useLocale } from '@/state/locale';
import { SPACE } from '@/theme';

/** "Where to?": the saved addresses in one tap each, or a new point on the map. */
export function DeliveryScreen() {
  const palette = usePalette();
  const { t } = useLocale();
  const { address, saved, choose } = useDeliveryAddress();
  const [mapOpen, setMapOpen] = useState(false);

  const pick = (next: Address) => {
    void choose(next);
    router.back();
  };
  const isSaved = saved.some(
    (entry) => address !== null && sameAddress(savedToAddress(entry), address),
  );

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
    >
      <View accessibilityRole="radiogroup" style={styles.options}>
        {address !== null && !isSaved && (
          <Choice
            icon="pin"
            title={formatAddressLine(address, t.address)}
            text={address.landmark}
            selected
            onPress={() => setMapOpen(true)}
          />
        )}
        {saved.map((entry) => {
          const option = savedToAddress(entry);
          return (
            <Choice
              key={entry.id}
              icon={addressIcon(entry.label)}
              title={savedAddressTitle(entry, t.address)}
              text={formatAddressLine(option, t.address)}
              selected={address !== null && sameAddress(address, option)}
              onPress={() => pick(option)}
            />
          );
        })}
      </View>
      <Button
        title={t.addresses.newAddress}
        icon="plus"
        variant="secondary"
        onPress={() => setMapOpen(true)}
      />
      <Button
        title={t.profile.addressesLink}
        variant="secondary"
        onPress={() => router.push('/addresses')}
      />
      <AddressMap
        visible={mapOpen}
        address={isSaved ? null : address}
        onClose={() => setMapOpen(false)}
        onPick={(picked) => {
          setMapOpen(false);
          pick(picked);
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: SPACE.lg, gap: SPACE.md, paddingBottom: SPACE.xxl },
  options: { gap: SPACE.sm },
});
