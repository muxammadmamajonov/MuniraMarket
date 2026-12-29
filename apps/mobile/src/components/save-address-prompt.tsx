import type { SavedAddress } from '@muniramarket/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { useAnnounce } from '@/hooks/use-announce';
import {
  MAX_SAVED_ADDRESSES,
  sameAddress,
  savedToAddress,
  toSavedAddressRequest,
  type Address,
} from '@/lib/address';
import { useLocale } from '@/state/locale';
import { useSession } from '@/state/session';
import { Button } from './button';

/** "Save to my addresses" for an address just entered: one tap, never required. */
export function SaveAddressPrompt({
  address,
  saved,
  onSaved,
}: {
  address: Address | null;
  /** `null` while not known. */
  saved: SavedAddress[] | null;
  onSaved: (address: SavedAddress) => void;
}) {
  const palette = usePalette();
  const { t } = useLocale();
  const { client } = useSession();
  const queries = useQueryClient();
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const text =
    state === 'saved'
      ? t.addresses.savedToList
      : state === 'failed'
        ? t.addresses.saveFailed
        : null;
  useAnnounce(text);

  const known =
    address !== null && saved?.some((entry) => sameAddress(savedToAddress(entry), address));
  const offer = address !== null && saved !== null && !known && saved.length < MAX_SAVED_ADDRESSES;
  if (state === 'saved' && known) {
    return <Text style={[styles.text, { color: palette.success }]}>{text}</Text>;
  }
  if (!offer) return null;

  const save = async () => {
    setState('saving');
    try {
      // The server makes an account's first address the default one.
      const created = await client.createAddress(toSavedAddressRequest(address, { label: '' }));
      setState('saved');
      onSaved(created);
      void queries.invalidateQueries({ queryKey: ['addresses'] });
    } catch {
      setState('failed');
    }
  };

  return (
    <>
      {state === 'failed' && <Text style={[styles.text, { color: palette.danger }]}>{text}</Text>}
      <Button
        title={t.addresses.saveForLater}
        variant="secondary"
        onPress={() => void save()}
        loading={state === 'saving'}
      />
    </>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 14, lineHeight: 20 },
});
