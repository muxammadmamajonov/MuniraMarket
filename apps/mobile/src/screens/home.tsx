import type { CategoryNode } from '@muniramarket/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, useSyncExternalStore } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Href } from 'expo-router';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { Button } from '@/components/button';
import { CartBar, useCartBarSpace } from '@/components/cart-bar';
import { CategoryTile } from '@/components/category-tile';
import { DeliveryRow } from '@/components/delivery-row';
import { Icon, type IconName } from '@/components/icon';
import { ProductCard } from '@/components/product-card';
import { ErrorState } from '@/components/screen-state';
import { SearchEntry } from '@/components/search-entry';
import { SectionHeader } from '@/components/section-header';
import { CategoryTileSkeleton, ProductCardSkeleton, SkeletonGroup } from '@/components/skeleton';
import { ToTopButton } from '@/components/to-top-button';
import { useAnnounce } from '@/hooks/use-announce';
import { useCategories, useDeals, useShelf } from '@/hooks/use-catalog';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { fitColumns, tileWidth } from '@/lib/layout';
import { RADIUS, SPACE } from '@/theme';

const PADDING = SPACE.lg;
const TILE_GAP = SPACE.sm;
const SHELF_CARD_WIDTH = 148;
/** Home shows about this many category tiles (whole rows); the Catalog tab has all of them. */
const HOME_CATEGORY_COUNT = 9;
/** Shelves are one request each, so only the first categories get one. */
const MAX_SHELVES = 8;
const SHELF_SIZE = 12;
/** The way back to the top appears after about a screenful. */
const TO_TOP_AFTER = 900;

/** Shelf card width: grows with the text, but always leaves the next card peeking in. */
function useShelfCardWidth(): number {
  const { width, fontScale } = useWindowDimensions();
  return Math.round(Math.min(SHELF_CARD_WIDTH * Math.max(1, fontScale), width * 0.62));
}

export function HomeScreen() {
  const palette = usePalette();
  const categories = useCategories();
  const queryClient = useQueryClient();
  const pull = usePullRefresh(() => queryClient.invalidateQueries());
  const list = useRef<FlatList<CategoryNode>>(null);
  const [scrolled, setScrolled] = useState(false);
  // The tab bar floats over the list on iOS; the cart bar does everywhere.
  const covered = useSafeAreaInsets().bottom + useCartBarSpace();

  // Shelves mount as they come near the screen, so opening the app does not fire a request and a
  // row of photos for every category at once.
  return (
    <>
      <FlatList
        ref={list}
        onScroll={({ nativeEvent }) => setScrolled(nativeEvent.contentOffset.y > TO_TOP_AFTER)}
        scrollEventThrottle={100}
        data={categories.data?.slice(0, MAX_SHELVES) ?? []}
        keyExtractor={(category) => category.id}
        renderItem={({ item }) => <Shelf category={item} />}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={3}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: palette.background }}
        contentContainerStyle={[styles.content, { paddingBottom: SPACE.xxl + covered }]}
        ListHeaderComponent={
          <View style={styles.header}>
            <SearchEntry />
            <View style={styles.address}>
              <DeliveryRow />
            </View>
            {categories.data !== undefined ? (
              <>
                <CategoryGrid categories={categories.data} />
                <ShelvesNotice />
                <DealsShelf />
              </>
            ) : categories.isError ? (
              <ErrorState onRetry={() => void categories.refetch()} />
            ) : (
              <HomeSkeleton />
            )}
          </View>
        }
        ListFooterComponent={categories.data !== undefined ? <OrderingInfo /> : undefined}
        refreshControl={
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={palette.brandText}
          />
        }
      />
      {scrolled && (
        <ToTopButton
          bottom={covered + SPACE.lg}
          onPress={() => list.current?.scrollToOffset({ offset: 0, animated: true })}
        />
      )}
      <CartBar />
    </>
  );
}

/** How paying and delivery work, in two lines, for whoever has scrolled past the shelves. */
function OrderingInfo() {
  const palette = usePalette();
  const { t } = useFormat();
  const facts: { icon: IconName; title: string; text: string }[] = [
    { icon: 'cash', title: t.home.info.paymentTitle, text: t.home.info.paymentText },
    { icon: 'truck', title: t.home.info.courierTitle, text: t.home.info.courierText },
  ];
  return (
    <View style={[styles.info, { backgroundColor: palette.surface }]}>
      {facts.map((fact) => (
        <View key={fact.icon} style={styles.fact} accessible>
          <Icon name={fact.icon} size={24} color={palette.brandText} />
          <View style={styles.factBody}>
            <Text style={[styles.factTitle, { color: palette.text }]}>{fact.title}</Text>
            <Text style={[styles.factText, { color: palette.textMuted }]}>{fact.text}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function useHomeTiles() {
  const { width, fontScale } = useWindowDimensions();
  const columns = fitColumns({
    width,
    padding: PADDING,
    gap: TILE_GAP,
    minTile: 100,
    fontScale,
    min: 2,
    max: width >= 600 ? 5 : 3,
  });
  const tile = tileWidth(width, PADDING, TILE_GAP, columns);
  return {
    count: Math.ceil(HOME_CATEGORY_COUNT / columns) * columns,
    tile,
    height: Math.round(tile * 1.18),
  };
}

function CategoryGrid({ categories }: { categories: CategoryNode[] }) {
  const { t } = useFormat();
  const { count, tile, height } = useHomeTiles();
  return (
    <View style={styles.section}>
      <SectionHeader title={t.home.categories} href="/catalog" />
      <View style={styles.grid}>
        {categories.slice(0, count).map((category) => (
          <CategoryTile key={category.id} category={category} width={tile} height={height} />
        ))}
      </View>
    </View>
  );
}

/** Category tiles and the first shelf, before the categories have loaded. */
function HomeSkeleton() {
  const { count, tile, height } = useHomeTiles();
  return (
    <SkeletonGroup>
      <View style={styles.header}>
        <View style={[styles.grid, styles.belowTitle]}>
          {Array.from({ length: count }, (_, index) => (
            <CategoryTileSkeleton key={index} width={tile} height={height} />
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

/** A category's first products; hidden when the category has none in stock. */
function Shelf({ category }: { category: CategoryNode }) {
  const { name } = useFormat();
  return (
    <View style={styles.shelf}>
      <ProductShelf
        title={name(category)}
        href={{ pathname: '/category/[slug]', params: { slug: category.slug } }}
        shelf={useShelf(category.slug, SHELF_SIZE)}
      />
    </View>
  );
}

/** Discounted products; no trace of it while there are none. */
function DealsShelf() {
  const { t } = useFormat();
  const shelf = useDeals(SHELF_SIZE);
  if (shelf.data === undefined) return null;
  return <ProductShelf title={t.home.deals.title} href="/deals" shelf={shelf} />;
}

/** A titled row of products that scrolls sideways. */
function ProductShelf({
  title,
  href,
  shelf,
}: {
  title: string;
  href: Href;
  shelf: Pick<ReturnType<typeof useShelf>, 'data' | 'isError'>;
}) {
  const cardWidth = useShelfCardWidth();
  const products = shelf.data?.items;

  // Failed shelves are covered by one notice above them, see ShelvesNotice.
  if (products === undefined ? shelf.isError : products.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionHeader title={title} href={href} />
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
  },
  header: {
    gap: SPACE.xl,
  },
  /** Space above, not a list gap: a hidden (empty) shelf must not leave a hole. */
  shelf: {
    paddingTop: SPACE.xl,
  },
  address: {
    marginTop: -SPACE.md,
  },
  info: {
    marginTop: SPACE.xxl,
    marginHorizontal: PADDING,
    padding: SPACE.lg,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    gap: SPACE.lg,
  },
  fact: {
    flexDirection: 'row',
    gap: SPACE.md,
  },
  factBody: {
    flex: 1,
    gap: 2,
  },
  factTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  factText: {
    fontSize: 14,
    lineHeight: 19,
  },
  section: {
    gap: SPACE.md,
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
