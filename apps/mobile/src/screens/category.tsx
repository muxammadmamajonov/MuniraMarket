import { Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/chip';
import { ProductGrid } from '@/components/product-grid';
import { ErrorState, LoadingState, MessageState } from '@/components/screen-state';
import { useCategories, useProductList } from '@/hooks/use-catalog';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { findCategoryPath } from '@/lib/catalog';
import { SPACE } from '@/theme';

/** Products of a category (subcategories included by the API), with subcategory chips. */
export function CategoryScreen({ slug }: { slug: string }) {
  const palette = usePalette();
  const { t, name, message } = useFormat();
  const categories = useCategories();
  const [activeSlug, setActiveSlug] = useState(slug);
  const [inStock, setInStock] = useState(false);
  const list = useProductList({ category: activeSlug, inStock });

  const path = categories.data ? findCategoryPath(categories.data, slug) : null;
  const node = path?.at(-1);
  const title = node ? name(node) : t.catalog.title;
  const children = node?.children ?? [];

  const header = (
    <View style={styles.header}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        style={styles.chipScroller}
      >
        <Chip
          label={t.catalog.inStockOnly}
          selected={inStock}
          onPress={() => setInStock(!inStock)}
        />
        {children.length > 0 && (
          <>
            <View style={[styles.divider, { backgroundColor: palette.border }]} />
            <Chip
              label={t.catalog.allInCategory}
              selected={activeSlug === slug}
              onPress={() => setActiveSlug(slug)}
            />
            {children.map((child) => (
              <Chip
                key={child.id}
                label={name(child)}
                selected={activeSlug === child.slug}
                onPress={() => setActiveSlug(child.slug)}
              />
            ))}
          </>
        )}
      </ScrollView>
      <Text style={[styles.count, { color: palette.textMuted }]}>
        {list.total === null ? ' ' : message(t.catalog.count, { count: list.total })}
      </Text>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title }} />
      <ProductGrid
        items={list.items}
        header={header}
        loadingMore={list.isFetchingNextPage}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        refreshing={list.isRefetching && !list.isFetchingNextPage}
        onRefresh={() => void list.refetch()}
        empty={
          list.isPending ? (
            <LoadingState />
          ) : list.isError ? (
            <ErrorState onRetry={() => void list.refetch()} />
          ) : (
            <MessageState icon="basket" title={t.catalog.empty} />
          )
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    marginHorizontal: -SPACE.lg,
    marginBottom: SPACE.sm,
    gap: SPACE.sm,
  },
  chipScroller: {
    flexGrow: 0,
  },
  chips: {
    paddingHorizontal: SPACE.lg,
    gap: SPACE.sm,
    alignItems: 'center',
  },
  divider: {
    width: StyleSheet.hairlineWidth * 2,
    height: 24,
  },
  count: {
    paddingHorizontal: SPACE.lg,
    fontSize: 13,
  },
});
