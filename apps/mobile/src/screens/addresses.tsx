import type { SavedAddress } from '@muniramarket/contracts';
import { router } from 'expo-router';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { ErrorState, LoadingState, MessageState } from '@/components/screen-state';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { useSavedAddresses } from '@/hooks/use-delivery';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import {
  MAX_SAVED_ADDRESSES,
  formatAddressLine,
  savedAddressTitle,
  savedToAddress,
} from '@/lib/address';
import { addressIcon } from '@/lib/address-names';
import { useSession } from '@/state/session';
import { RADIUS, SPACE, TAP } from '@/theme';

/** The account's saved addresses; one tap opens an address to change or delete it. */
export function AddressesScreen() {
  const palette = usePalette();
  const { t, message } = useFormat();
  const { status, refresh } = useSession();
  const query = useSavedAddresses();
  const pull = usePullRefresh(query.refetch);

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

  const full = query.data.length >= MAX_SAVED_ADDRESSES;
  const add = () => router.push({ pathname: '/addresses/[id]', params: { id: 'new' } });
  return (
    <FlatList
      data={query.data}
      keyExtractor={(address) => address.id}
      renderItem={({ item }) => <AddressRow address={item} />}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={pull.refreshing}
          onRefresh={pull.onRefresh}
          tintColor={palette.brandText}
        />
      }
      ListEmptyComponent={
        <MessageState
          icon="pin"
          title={t.addresses.emptyTitle}
          text={t.addresses.emptyHint}
          action={{ title: t.addresses.add, onPress: add }}
        />
      }
      ListFooterComponent={
        query.data.length === 0 ? undefined : full ? (
          <Text style={[styles.line, { color: palette.textMuted }]}>
            {message(t.addresses.limitReached, { max: MAX_SAVED_ADDRESSES })}
          </Text>
        ) : (
          <Button title={t.addresses.add} icon="plus" onPress={add} />
        )
      }
    />
  );
}

function AddressRow({ address }: { address: SavedAddress }) {
  const palette = usePalette();
  const { t } = useFormat();
  const title = savedAddressTitle(address, t.address);
  const line = formatAddressLine(savedToAddress(address), t.address);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/addresses/[id]', params: { id: address.id } })}
      accessibilityRole="button"
      accessibilityLabel={[
        title,
        line === title ? '' : line,
        address.is_default ? t.addresses.isDefault : '',
      ]
        .filter((part) => part !== '')
        .join(', ')}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: palette.surface, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Icon name={addressIcon(address.label)} size={24} color={palette.brandText} />
      <View style={styles.text}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: palette.text }]} numberOfLines={2}>
            {title}
          </Text>
          {address.is_default && (
            <Text
              style={[
                styles.badge,
                { color: palette.brandText, backgroundColor: palette.brandSoft },
              ]}
            >
              {t.addresses.isDefault}
            </Text>
          )}
        </View>
        {line !== title && <Text style={[styles.line, { color: palette.textMuted }]}>{line}</Text>}
      </View>
      <Icon name="chevronRight" size={16} color={palette.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: SPACE.lg, gap: SPACE.md, paddingBottom: SPACE.xxl, flexGrow: 1 },
  row: {
    minHeight: TAP + 16,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    padding: SPACE.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
  },
  text: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  title: { fontSize: 16, fontWeight: '600', flexShrink: 1 },
  badge: {
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
  },
  line: { fontSize: 14, lineHeight: 20 },
});
