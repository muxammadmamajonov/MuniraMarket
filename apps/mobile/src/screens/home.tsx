import type { CategoryNode } from '@muniramarket/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { CategoryTile } from '@/components/category-tile';
import { Icon } from '@/components/icon';
import { ProductCard } from '@/components/product-card';
import { ErrorState, LoadingState } from '@/components/screen-state';
import { useCategories, useShelf } from '@/hooks/use-catalog';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { RADIUS, SPACE, TAP } from '@/theme';

const PADDING = SPACE.lg;
const SHELF_CARD_WIDTH = 148;
/** Home shows this many category tiles; the Catalog tab has all of them. */
const HOME_CATEGORY_COUNT = 8;
/** Shelves are one request each, so only the first categories get one. */
const MAX_SHELVES = 8;

export function HomeScreen() {
  const palette = usePalette();
  const { t } = useFormat();
  const categories = useCategories();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await queryClient.invalidateQueries();
    setRefreshing(false);
  };

  return (
    <ScrollView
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
    >
      <SearchEntry />
      <View style={[styles.delivery, { backgroundColor: palette.brandSoft }]}>
        <Icon name="truck" size={18} color={palette.brandText} />
        <Text style={[styles.deliveryText, { color: palette.brandText }]}>{t.home.delivery}</Text>
      </View>

      {categories.isPending ? (
        <LoadingState />
      ) : categories.isError ? (
        <ErrorState onRetry={() => void categories.refetch()} />
      ) : (
        <>
          <CategoryGrid categories={categories.data} />
          {categories.data.slice(0, MAX_SHELVES).map((category) => (
            <Shelf key={category.id} category={category} />
          ))}
        </>
      )}
    </ScrollView>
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

function SectionHeader({
  title,
  href,
}: {
  title: string;
  href: Parameters<typeof Link>[0]['href'];
}) {
  const palette = usePalette();
  const { t } = useFormat();
  return (
    <View style={styles.sectionHeader}>
      <Text
        style={[styles.sectionTitle, { color: palette.text }]}
        accessibilityRole="header"
        numberOfLines={1}
      >
        {title}
      </Text>
      <Link href={href} asChild>
        <Pressable
          hitSlop={8}
          accessibilityRole="link"
          accessibilityLabel={`${t.home.seeAll}: ${title}`}
          style={styles.seeAll}
        >
          <Text style={[styles.seeAllText, { color: palette.brandText }]}>{t.home.seeAll}</Text>
          <Icon name="chevronRight" size={14} color={palette.brandText} />
        </Pressable>
      </Link>
    </View>
  );
}

function CategoryGrid({ categories }: { categories: CategoryNode[] }) {
  const { t } = useFormat();
  const { width } = useWindowDimensions();
  const columns = width >= 600 ? 6 : 4;
  const gap = SPACE.md;
  const tileWidth = Math.floor((width - PADDING * 2 - gap * (columns - 1)) / columns);
  return (
    <View style={styles.section}>
      <SectionHeader title={t.home.categories} href="/catalog" />
      <View style={[styles.grid, { gap, paddingHorizontal: PADDING }]}>
        {categories.slice(0, HOME_CATEGORY_COUNT).map((category) => (
          <CategoryTile key={category.id} category={category} width={tileWidth} />
        ))}
      </View>
    </View>
  );
}

/** Horizontal row of a category's first products; hidden when the category has none in stock. */
function Shelf({ category }: { category: CategoryNode }) {
  const palette = usePalette();
  const { name } = useFormat();
  const shelf = useShelf(category.slug);

  if (shelf.isError || (shelf.isSuccess && shelf.data.items.length === 0)) return null;

  return (
    <View style={styles.section}>
      <SectionHeader
        title={name(category)}
        href={{ pathname: '/category/[slug]', params: { slug: category.slug } }}
      />
      {shelf.isPending ? (
        <View style={[styles.shelfRow, styles.skeletonRow]}>
          {[0, 1, 2].map((key) => (
            <View key={key} style={{ width: SHELF_CARD_WIDTH }}>
              <View style={[styles.skeletonPhoto, { backgroundColor: palette.tile }]} />
              <View style={styles.skeletonBody}>
                <View style={[styles.skeletonLine, { backgroundColor: palette.surface }]} />
                <View
                  style={[
                    styles.skeletonLine,
                    styles.skeletonShort,
                    { backgroundColor: palette.surface },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          horizontal
          data={shelf.data.items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <ProductCard product={item} width={SHELF_CARD_WIDTH} />}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.shelfRow}
          initialNumToRender={3}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: SPACE.sm,
    paddingBottom: SPACE.xxl,
    gap: SPACE.xl,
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
    rowGap: SPACE.md,
  },
  shelfRow: {
    paddingHorizontal: PADDING,
    gap: SPACE.md,
  },
  skeletonRow: {
    flexDirection: 'row',
    overflow: 'hidden',
  },
  skeletonPhoto: {
    width: SHELF_CARD_WIDTH,
    aspectRatio: 1,
    borderRadius: RADIUS.md,
  },
  skeletonBody: {
    // About the height of a card's price, two-line name and unit line.
    height: 86,
  },
  skeletonLine: {
    height: 14,
    borderRadius: 7,
    marginTop: SPACE.sm,
  },
  skeletonShort: {
    width: '60%',
  },
});
