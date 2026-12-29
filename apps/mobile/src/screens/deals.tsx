import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { CartBar } from '@/components/cart-bar';
import { FollowRow } from '@/components/follow-row';
import { ListTools, useListTools } from '@/components/list-tools';
import { ProductGrid, ProductGridSkeleton } from '@/components/product-grid';
import { ErrorState, MessageState } from '@/components/screen-state';
import { useAnnounce } from '@/hooks/use-announce';
import { useProductList } from '@/hooks/use-catalog';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { LIST_SORTS } from '@/lib/catalog';
import { SPACE } from '@/theme';

/** Everything with a price below its previous one. */
export function DealsScreen() {
  const palette = usePalette();
  const { t, message } = useFormat();
  const tools = useListTools();
  const list = useProductList({ onSale: true, ...tools.query });
  const pull = usePullRefresh(list.refetch);
  const count = list.total === null ? null : message(t.catalog.count, { count: list.total });
  useAnnounce(count);

  return (
    <>
      <ProductGrid
        items={list.items}
        header={
          list.total === 0 && !tools.inStock ? undefined : (
            <View style={styles.header}>
              <FollowRow entries={[]} lead={<ListTools tools={tools} sorts={LIST_SORTS} />} />
              <Text style={[styles.count, { color: palette.textMuted }]}>{count ?? ' '}</Text>
            </View>
          )
        }
        loadingMore={list.isFetchingNextPage}
        loadMoreFailed={list.isFetchNextPageError}
        onRetryMore={() => void list.fetchNextPage()}
        onEndReached={list.loadMore}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        empty={
          list.isPending ? (
            <ProductGridSkeleton />
          ) : list.isError ? (
            <ErrorState onRetry={() => void list.refetch()} />
          ) : tools.inStock ? (
            <MessageState
              icon="tag"
              title={t.feedback.noneInStock}
              action={{ title: t.feedback.showAll, onPress: () => tools.setInStock(false) }}
            />
          ) : (
            <MessageState
              icon="tag"
              title={t.home.deals.emptyTitle}
              text={t.home.deals.emptyHint}
              action={{ title: t.cart.goToCatalog, onPress: () => router.navigate('/catalog') }}
            />
          )
        }
      />
      <CartBar />
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    marginHorizontal: -SPACE.lg,
    marginBottom: SPACE.sm,
    gap: SPACE.md,
  },
  count: {
    paddingHorizontal: SPACE.lg,
    fontSize: 13,
  },
});
