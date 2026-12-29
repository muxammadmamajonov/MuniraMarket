import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CartBar } from '@/components/cart-bar';
import { CategoryRail } from '@/components/category-rail';
import { Chip } from '@/components/chip';
import { FollowRow } from '@/components/follow-row';
import { ListTools, useListTools } from '@/components/list-tools';
import { ProductGrid, ProductGridSkeleton } from '@/components/product-grid';
import { ErrorState, MessageState } from '@/components/screen-state';
import { useAnnounce } from '@/hooks/use-announce';
import { useCategories, useProductList } from '@/hooks/use-catalog';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { LIST_SORTS, findCategoryPath } from '@/lib/catalog';
import { SPACE } from '@/theme';

/**
 * Products of an aisle or of one of its shelves (the API includes what is below). The other aisles
 * and the shelves beside it stay within reach at the top.
 */
export function CategoryScreen({ slug }: { slug: string }) {
  const palette = usePalette();
  const { t, name, message } = useFormat();
  const categories = useCategories();
  const [activeSlug, setActiveSlug] = useState(slug);
  const tools = useListTools();
  const list = useProductList({ category: activeSlug, ...tools.query });
  const pull = usePullRefresh(list.refetch);

  const path = categories.data ? findCategoryPath(categories.data, activeSlug) : null;
  const aisle = path?.[0];
  const node = path?.at(-1);
  const title = node ? name(node) : t.catalog.title;
  const shelves = aisle?.children ?? [];
  const count = list.total === null ? null : message(t.catalog.count, { count: list.total });
  useAnnounce(count);

  const header = (
    <View style={styles.header}>
      {categories.data !== undefined && (
        <CategoryRail
          categories={categories.data}
          active={aisle?.slug}
          onSelect={(category) => setActiveSlug(category.slug)}
        />
      )}
      {aisle !== undefined && shelves.length > 0 && (
        <FollowRow
          entries={[
            {
              key: `${aisle.id}-all`,
              selected: activeSlug === aisle.slug,
              node: (
                <Chip
                  label={t.catalog.allInCategory}
                  selected={activeSlug === aisle.slug}
                  onPress={() => setActiveSlug(aisle.slug)}
                />
              ),
            },
            ...shelves.map((shelf) => ({
              key: shelf.id,
              selected: activeSlug === shelf.slug,
              node: (
                <Chip
                  label={name(shelf)}
                  selected={activeSlug === shelf.slug}
                  onPress={() => setActiveSlug(shelf.slug)}
                />
              ),
            })),
          ]}
        />
      )}
      <FollowRow entries={[]} lead={<ListTools tools={tools} sorts={LIST_SORTS} />} />
      <Text style={[styles.count, { color: palette.textMuted }]}>{count ?? ' '}</Text>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title }} />
      <ProductGrid
        items={list.items}
        header={header}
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
              icon="basket"
              title={t.feedback.noneInStock}
              action={{ title: t.feedback.showAll, onPress: () => tools.setInStock(false) }}
            />
          ) : (
            <MessageState
              icon="basket"
              title={t.catalog.empty}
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
