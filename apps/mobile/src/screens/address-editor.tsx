import type { SavedAddress } from '@muniramarket/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { AddressMap } from '@/components/address-map';
import { Button } from '@/components/button';
import { Panel } from '@/components/panel';
import { ErrorState, LoadingState, MessageState } from '@/components/screen-state';
import { Segmented } from '@/components/segmented';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { TextField } from '@/components/text-field';
import { useAnnounce } from '@/hooks/use-announce';
import { useDeliveryAddress, useSavedAddresses } from '@/hooks/use-delivery';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import {
  ADDRESS_LABEL_MAX,
  MAX_SAVED_ADDRESSES,
  formatAddressLine,
  isCompleteAddress,
  savedToAddress,
  toSavedAddressRequest,
  type Address,
  type AddressKind,
} from '@/lib/address';
import { kindOfLabel } from '@/lib/address-names';
import { ApiError } from '@/lib/api';
import { useSession } from '@/state/session';
import { SPACE } from '@/theme';

/** One saved address, or a new one (`id` null): the point on the map, its name, "default". */
export function AddressEditorScreen({ id }: { id: string | null }) {
  const palette = usePalette();
  const { t } = useFormat();
  const { status, refresh } = useSession();
  const query = useSavedAddresses();

  if (status === 'loading') return <LoadingState />;
  if (status === 'error') return <ErrorState onRetry={() => void refresh()} />;
  if (status === 'anonymous') {
    return (
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: palette.background }}
        contentContainerStyle={styles.content}
      >
        <SignInPrompt />
      </ScrollView>
    );
  }
  if (query.isPending) return <LoadingState />;
  if (query.data === undefined) return <ErrorState onRetry={() => void query.refetch()} />;

  const existing = id === null ? null : query.data.find((entry) => entry.id === id);
  if (existing === undefined) {
    return (
      <MessageState
        icon="pin"
        title={t.addresses.notFound}
        action={{ title: t.addresses.title, onPress: () => router.dismissTo('/addresses') }}
      />
    );
  }
  return <Editor existing={existing} count={query.data.length} />;
}

type Notice = 'limit' | 'failed' | 'deleteFailed' | 'needPoint';

function Editor({ existing, count }: { existing: SavedAddress | null; count: number }) {
  const palette = usePalette();
  const { t, message } = useFormat();
  const { client, user } = useSession();
  const queries = useQueryClient();
  const { replace } = useDeliveryAddress();
  const a = t.addresses;
  const kind = existing !== null ? kindOfLabel(existing.label) : count === 0 ? 'home' : 'other';
  const [address, setAddress] = useState<Address | null>(
    existing === null ? null : savedToAddress(existing),
  );
  const [choice, setChoice] = useState<AddressKind>(kind);
  const [custom, setCustom] = useState(kind === 'other' ? (existing?.label ?? '') : '');
  const [isDefault, setIsDefault] = useState(existing?.is_default ?? count === 0);
  const [mapOpen, setMapOpen] = useState(false);
  const [busy, setBusy] = useState<'saving' | 'deleting' | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const atLimit = existing === null && count >= MAX_SAVED_ADDRESSES;

  const noticeText =
    atLimit || notice === 'limit'
      ? message(a.limitReached, { max: MAX_SAVED_ADDRESSES })
      : notice === null
        ? null
        : { failed: a.saveFailed, deleteFailed: a.deleteFailed, needPoint: a.needPoint }[notice];
  useAnnounce(noticeText);

  const leave = async () => {
    await queries.invalidateQueries({ queryKey: ['addresses', user?.id] });
    router.back();
  };

  const save = async () => {
    if (!isCompleteAddress(address)) return setNotice('needPoint');
    setBusy('saving');
    setNotice(null);
    const request = toSavedAddressRequest(address, {
      label: { home: a.labelHome, work: a.labelWork, other: custom }[choice],
      isDefault: existing === null || isDefault !== existing.is_default ? isDefault : undefined,
    });
    try {
      if (existing === null) await client.createAddress(request);
      else {
        await client.updateAddress(existing.id, request);
        await replace(savedToAddress(existing), address);
      }
      await leave();
    } catch (error) {
      setBusy(null);
      const limit = error instanceof ApiError && error.code === 'address_limit_reached';
      setNotice(limit ? 'limit' : 'failed');
    }
  };

  const remove = async (saved: SavedAddress) => {
    setBusy('deleting');
    setNotice(null);
    try {
      await client.deleteAddress(saved.id);
    } catch (error) {
      // Deleted on another device already: that is what was asked for.
      if (!(error instanceof ApiError && error.code === 'address_not_found')) {
        setBusy(null);
        setNotice('deleteFailed');
        return;
      }
    }
    await replace(savedToAddress(saved), null);
    // Leave first: once the list is read again this address is "not found".
    router.back();
    void queries.invalidateQueries({ queryKey: ['addresses', user?.id] });
  };
  const confirmRemove = (saved: SavedAddress) =>
    Alert.alert(a.deleteTitle, a.deleteText, [
      { text: a.keep, style: 'cancel' },
      { text: a.delete, style: 'destructive', onPress: () => void remove(saved) },
    ]);

  return (
    <>
      <Stack.Screen options={{ title: existing === null ? a.newAddress : a.editTitle }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        style={{ backgroundColor: palette.background }}
        contentContainerStyle={styles.content}
      >
        <Panel title={a.pointSection}>
          {address !== null && (
            <View style={styles.lines}>
              <Text style={[styles.text, styles.bold, { color: palette.text }]}>
                {formatAddressLine(address, t.address)}
              </Text>
              {address.landmark.trim() !== '' && (
                <Text style={[styles.text, { color: palette.textMuted }]}>{address.landmark}</Text>
              )}
            </View>
          )}
          <Button
            title={address === null ? a.chooseOnMap : a.changeOnMap}
            icon="pin"
            variant={address === null ? 'primary' : 'secondary'}
            disabled={busy !== null}
            onPress={() => setMapOpen(true)}
          />
        </Panel>

        <Panel title={a.labelSection}>
          <Segmented
            label={a.labelSection}
            value={choice}
            onChange={setChoice}
            options={[
              { value: 'home', label: a.labelHome },
              { value: 'work', label: a.labelWork },
              { value: 'other', label: a.labelOther },
            ]}
          />
          {choice === 'other' && (
            <TextField
              label={a.labelSection}
              hint={t.personal.optional}
              value={custom}
              onChangeText={setCustom}
              placeholder={a.labelPlaceholder}
              maxLength={ADDRESS_LABEL_MAX}
            />
          )}
        </Panel>

        <Panel>
          <View style={styles.switchRow}>
            <Text style={[styles.text, styles.switchLabel, { color: palette.text }]}>
              {a.makeDefault}
            </Text>
            <Switch
              value={isDefault}
              onValueChange={setIsDefault}
              // The default moves by choosing another one; there is always one.
              disabled={busy !== null || existing?.is_default === true || count === 0}
              trackColor={{ true: palette.brand }}
              accessibilityLabel={a.makeDefault}
            />
          </View>
        </Panel>

        {noticeText !== null && (
          <Text style={[styles.text, { color: palette.danger }]}>{noticeText}</Text>
        )}
        <Button
          title={a.save}
          onPress={() => void save()}
          loading={busy === 'saving'}
          disabled={atLimit || busy === 'deleting'}
        />
        {existing !== null && (
          <Button
            title={a.delete}
            icon="trash"
            variant="secondary"
            onPress={() => confirmRemove(existing)}
            loading={busy === 'deleting'}
            disabled={busy === 'saving'}
          />
        )}
      </ScrollView>
      <AddressMap
        visible={mapOpen}
        address={address}
        onClose={() => setMapOpen(false)}
        onPick={(picked) => {
          setAddress(picked);
          setNotice(null);
          setMapOpen(false);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: SPACE.lg, gap: SPACE.md, paddingBottom: SPACE.xxl },
  lines: { gap: 2 },
  text: { fontSize: 15, lineHeight: 21 },
  bold: { fontWeight: '600' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  switchLabel: { flex: 1 },
});
