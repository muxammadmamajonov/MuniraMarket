import type { CategoryNode } from '@muniramarket/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useSyncExternalStore } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { Button } from '@/components/button';
import { CategoryTile } from '@/components/category-tile';
import { Icon } from '@/components/icon';
import { ProductCard } from '@/components/product-card';
import { ErrorState } from '@/components/screen-state';
import { CategoryTileSkeleton, ProductCardSkeleton, SkeletonGroup } from '@/components/skeleton';
import { useAnnounce } from '@/hooks/use-announce';
import { useCategories, useShelf } from '@/hooks/use-catalog';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { fitColumns, tileWidth } from '@/lib/layout';
import { RADIUS, SPACE, TAP } from '@/theme';

const PADDING = SPACE.lg;
const TILE_GAP = SPACE.md;
const SHELF_CARD_WIDTH = 148;
/** Home shows about this many category tiles (whole rows); the Catalog tab has all of them. */
const HOME_CATEGORY_COUNT = 8;
/** Shelves are one request each, so only the first categories get one. */
const MAX_SHELVES = 8;
const SHELF_SIZE = 12;

/** Shelf card width: grows with the text, but always leaves the next card peeking in. */
function useShelfCardWidth(): number {
  const { width, fontScale } = useWindowDimensions();
  return Math.round(Math.min(SHELF_CARD_WIDTH * Math.max(1, fontScale), width * 0.62));
}

export function HomeScreen() {
  const palette = usePalette();
  const { t } = useFormat();
  const categories = useCategories();
  const queryClient = useQueryClient();
  const pull = usePullRefresh(() => queryClient.invalidateQueries());

  return (
    // Shelves mount as they come near the screen, so opening the app does not fire a request and
    // a row of photos for every category at once.
    <FlatList
      data={categories.data?.slice(0, MAX_SHELVES) ?? []}
      keyExtractor={(category) => category.id}
      renderItem={({ item }) => <Shelf category={item} />}
      initialNumToRender={2}
      maxToRenderPerBatch={2}
      windowSize={3}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      ListHeaderComponent={
        <View style={styles.header}>
          <SearchEntry />
          <View style={[styles.delivery, { backgroundColor: palette.brandSoft }]}>
            <Icon name="truck" size={18} color={palette.brandText} />
            <Text style={[styles.deliveryText, { color: palette.brandText }]}>
              {t.home.delivery}
            </Text>
          </View>
          {categories.data !== undefined ? (
            <>
              <CategoryGrid categories={categories.data} />
              <ShelvesNotice />
            </>
          ) : categories.isError ? (
            <ErrorState onRetry={() => void categories.refetch()} />
          ) : (
            <HomeSkeleton />
          )}
        </View>
      }
      refreshControl={
        <RefreshControl
          refreshing={pull.refreshing}
          onRefresh={pull.onRefresh}
          tintColor={palette.brandText}
        />
      }
    />
  );
}

/** Looks like a search field; opens the search screen, which owns the real input. */
function SearchEntry() {
  const palette = usePalette();
  const { t } = useFormat();
  return (
    <Pressable
      onPress={() => router.push('/search')}
      accessibilityRole="search"
      accessibilityLabel={t.home.searchPlaceholder}
      style={({ pressed }) => [
        styles.search,
        { backgroundColor: palette.surface, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Icon name="search" size={20} color={palette.textMuted} />
      <Text style={[styles.searchText, { color: palette.textMuted }]}>
        {t.home.searchPlaceholder}
      </Text>
    </Pressable>
  );
}

function SectionHeader({ title, href }: { title: string; href: Href }) {
  const palette = usePalette();
  const { t } = useFormat();
  return (
    <View style={styles.sectionHeader}>
      <Text
        style={[styles.sectionTitle, { color: palette.text }]}
        accessibilityRole="header"
        numberOfLines={2}
      >
        {title}
      </Text>
      <Pressable
        onPress={() => router.navigate(href)}
        hitSlop={8}
        accessibilityRole="link"
        accessibilityLabel={`${t.home.seeAll}: ${title}`}
        style={({ pressed }) => [styles.seeAll, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Text style={[styles.seeAllText, { color: palette.brandText }]}>{t.home.seeAll}</Text>
        <Icon name="chevronRight" size={14} color={palette.brandText} />
      </Pressable>
    </View>
  );
}

function useHomeTiles() {
  const { width, fontScale } = useWindowDimensions();
  const columns = fitColumns({
    width,
    padding: PADDING,
    gap: TILE_GAP,
    minTile: 72,
    fontScale,
    min: 2,
    max: width >= 600 ? 6 : 4,
  });
  return {
    count: Math.ceil(HOME_CATEGORY_COUNT / columns) * columns,
    tile: tileWidth(width, PADDING, TILE_GAP, columns),
  };
}

function CategoryGrid({ categories }: { categories: CategoryNode[] }) {
  const { t } = useFormat();
  const { count, tile } = useHomeTiles();
  return (
    <View style={styles.section}>
      <SectionHeader title={t.home.categories} href="/catalog" />
      <View style={styles.grid}>
        {categories.slice(0, count).map((category) => (
          <CategoryTile key={category.id} category={category} width={tile} />
        ))}
      </View>
    </View>
  );
}

/** Category tiles and the first shelf, before the categories have loaded. */
function HomeSkeleton() {
  const { count, tile } = useHomeTiles();
  return (
    <SkeletonGroup>
      <View style={styles.header}>
        <View style={[styles.grid, styles.belowTitle]}>
          {Array.from({ length: count }, (_, index) => (
            <CategoryTileSkeleton key={index} width={tile} />
          ))}
        </View>
        <View style={styles.belowTitle}>
          <ShelfSkeletonRow />
        </View>
      </View>
    </SkeletonGroup>
  );
}

function ShelfSkeletonRow() {
  const cardWidth = useShelfCardWidth();
  return (
    <View style={[styles.shelfRow, styles.skeletonRow]}>
      {[0, 1, 2].map((key) => (
        <ProductCardSkeleton key={key} width={cardWidth} />
      ))}
    </View>
  );
}

/** Horizontal row of a category's first products; hidden when the category has none in stock. */
function Shelf({ category }: { category: CategoryNode }) {
  const { name } = useFormat();
  const shelf = useShelf(category.slug, SHELF_SIZE);
  const cardWidth = useShelfCardWidth();
  const products = shelf.data?.items;

  // Failed shelves are covered by one notice above them, see ShelvesNotice.
  if (products === undefined ? shelf.isError : products.length === 0) return null;

  return (
    <View style={[styles.section, styles.shelf]}>
      <SectionHeader
        title={name(category)}
        href={{ pathname: '/category/[slug]', params: { slug: category.slug } }}
      />
      {products !== undefined ? (
        <FlatList
          horizontal
          data={products}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <ProductCard product={item} width={cardWidth} />}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.shelfRow}
          initialNumToRender={3}
        />
      ) : (
        <SkeletonGroup>
          <ShelfSkeletonRow />
        </SkeletonGroup>
      )}
    </View>
  );
}

/** True while at least one shelf has failed and has nothing older to show. */
function useShelvesFailed(): boolean {
  const cache = useQueryClient().getQueryCache();
  return useSyncExternalStore(
    (onChange) => cache.subscribe(onChange),
    () =>
      cache
        .findAll({ queryKey: ['shelf'] })
        .some(({ state }) => state.status === 'error' && state.data === undefined),
  );
}

/** One notice for all shelves that did not load; the shelves themselves stay hidden. */
function ShelvesNotice() {
  const palette = usePalette();
  const { t } = useFormat();
  const queryClient = useQueryClient();
  const failed = useShelvesFailed();
  useAnnounce(failed ? t.errors.title : null);
  if (!failed) return null;
  return (
    <View style={[styles.notice, { backgroundColor: palette.surface }]}>
      <Text style={[styles.noticeText, { color: palette.textMuted }]}>
        {t.errors.title}. {t.errors.message}
      </Text>
      <Button
        title={t.errors.retry}
        variant="secondary"
        onPress={() =>
          void queryClient.resetQueries({
            queryKey: ['shelf'],
            predicate: (query) => query.state.status === 'error' && query.state.data === undefined,
          })
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: SPACE.sm,
    paddingBottom: SPACE.xxl,
  },
  header: {
    gap: SPACE.xl,
  },
  /** Space above, not a list gap: a hidden (empty) shelf must not leave a hole. */
  shelf: {
    paddingTop: SPACE.xl,
  },
  search: {
    marginHorizontal: PADDING,
    minHeight: TAP,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingHorizontal: SPACE.md,
  },
  searchText: {
    fontSize: 16,
    flexShrink: 1,
  },
  delivery: {
    marginHorizontal: PADDING,
    marginTop: -SPACE.md,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  deliveryText: {
    fontSize: 14,
    fontWeight: '600',
    flexShrink: 1,
  },
  section: {
    gap: SPACE.md,
  },
  sectionHeader: {
    paddingHorizontal: PADDING,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.md,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
    flexShrink: 1,
  },
  seeAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 32,
  },
  seeAllText: {
    fontSize: 15,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: TILE_GAP,
    paddingHorizontal: PADDING,
  },
  belowTitle: {
    // Room for the section title that will stand above.
    marginTop: 32 + SPACE.md,
  },
  shelfRow: {
    paddingHorizontal: PADDING,
    gap: SPACE.md,
  },
  skeletonRow: {
    flexDirection: 'row',
    overflow: 'hidden',
  },
  notice: {
    marginHorizontal: PADDING,
    padding: SPACE.lg,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    gap: SPACE.md,
  },
  noticeText: {
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
  },
});
