import {
  ORDER_STATUS_GROUPS,
  type OrderStatusGroup,
  type OrderSummary,
} from '@muniramarket/contracts';
import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { FollowRow } from '@/components/follow-row';
import { Icon } from '@/components/icon';
import { PhotoTile } from '@/components/photo-tile';
import { ErrorState, LoadingState, MessageState } from '@/components/screen-state';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { StatusBadge } from '@/components/status-badge';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { formatDateTime } from '@/lib/order-timeline';
import { useSession } from '@/state/session';
import { RADIUS, SPACE } from '@/theme';

const PAGE_SIZE = 20;

/** The customer's orders from every version of the shop, newest first. */
export function OrdersScreen() {
  const palette = usePalette();
  const { t } = useFormat();
  const { status, user, client, refresh } = useSession();
  const [group, setGroup] = useState<OrderStatusGroup>('all');
  const query = useInfiniteQuery({
    queryKey: ['orders', user?.id, group],
    queryFn: ({ pageParam }) => client.orders(pageParam, PAGE_SIZE, group),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.total_pages ? last.page + 1 : undefined),
    enabled: user !== null,
  });
  const { refreshing, onRefresh } = usePullRefresh(query.refetch);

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

  const tabs = t.orders.tabs;
  const empty = {
    all: { title: tabs.emptyAll, text: tabs.emptyAllHint },
    active: { title: tabs.emptyActive, text: tabs.emptyActiveHint },
    delivering: { title: tabs.emptyDelivering, text: tabs.emptyDeliveringHint },
    done: { title: tabs.emptyDone, text: tabs.emptyDoneHint },
    cancelled: { title: tabs.emptyCancelled, text: tabs.emptyCancelledHint },
  }[group];

  return (
    <FlatList
      data={query.data?.pages.flatMap((page) => page.items) ?? []}
      keyExtractor={(order) => order.id}
      renderItem={({ item }) => <OrderCard order={item} />}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={palette.brandText}
        />
      }
      ListHeaderComponent={
        <View
          style={styles.tabs}
          accessibilityRole="tablist"
          accessibilityLabel={t.orders.tabs.label}
        >
          <FollowRow
            entries={ORDER_STATUS_GROUPS.map((value) => ({
              key: value,
              selected: value === group,
              node: (
                <Chip
                  label={t.orders.tabs[value]}
                  selected={value === group}
                  onPress={() => setGroup(value)}
                />
              ),
            }))}
          />
        </View>
      }
      ListEmptyComponent={
        query.isPending ? (
          <LoadingState />
        ) : query.isError ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : (
          <MessageState
            icon="receipt"
            title={empty.title}
            text={empty.text}
            action={{ title: t.cart.goToCatalog, onPress: () => router.dismissTo('/catalog') }}
          />
        )
      }
      onEndReached={() => {
        if (query.hasNextPage && !query.isFetchingNextPage && !query.isFetchNextPageError) {
          void query.fetchNextPage();
        }
      }}
      ListFooterComponent={
        query.isFetchingNextPage ? (
          <ActivityIndicator color={palette.brandText} />
        ) : query.isFetchNextPageError ? (
          <Button
            title={t.errors.retry}
            variant="secondary"
            onPress={() => void query.fetchNextPage()}
          />
        ) : undefined
      }
    />
  );
}

function OrderCard({ order }: { order: OrderSummary }) {
  const palette = usePalette();
  const { t, price, message } = useFormat();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/orders/[id]', params: { id: order.id } })}
      accessibilityRole="link"
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: palette.surface, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <View style={styles.head}>
        <View style={styles.headText}>
          <Text style={[styles.number, { color: palette.text }]}>№ {order.number}</Text>
          <Text style={[styles.meta, { color: palette.textMuted }]}>
            {formatDateTime(order.created_at)} ·{' '}
            {message(t.cart.items, { count: order.item_count })}
          </Text>
        </View>
        <Icon name="chevronRight" size={18} color={palette.textMuted} />
      </View>
      {order.thumbnails.length > 0 && (
        <View style={styles.thumbs}>
          {order.thumbnails.slice(0, 4).map((item, index) => (
            <PhotoTile
              key={item.product_id ?? `gone-${index}`}
              url={item.image_url}
              size="sm"
              style={styles.thumb}
            />
          ))}
        </View>
      )}
      <View style={styles.head}>
        <StatusBadge status={order.status} />
        <Text style={[styles.total, { color: palette.text }]}>{price(order.total_uzs)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  /** The chips run off the screen, past the list's side padding. */
  tabs: { marginHorizontal: -SPACE.lg },
  content: { padding: SPACE.lg, gap: SPACE.md, flexGrow: 1 },
  card: { padding: SPACE.lg, borderRadius: RADIUS.lg, borderCurve: 'continuous', gap: SPACE.md },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACE.sm,
  },
  headText: { flex: 1, gap: 2 },
  number: { fontSize: 16, fontWeight: '700' },
  meta: { fontSize: 13 },
  thumbs: { flexDirection: 'row', gap: SPACE.sm },
  thumb: { width: 56 },
  total: { fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
