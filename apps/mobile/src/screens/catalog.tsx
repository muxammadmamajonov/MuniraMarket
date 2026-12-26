import { RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { CategoryTile } from '@/components/category-tile';
import { ErrorState } from '@/components/screen-state';
import { CategoryTileSkeleton, SkeletonGroup } from '@/components/skeleton';
import { useCategories } from '@/hooks/use-catalog';
import { usePalette } from '@/hooks/use-palette';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { fitColumns, tileWidth } from '@/lib/layout';
import { SPACE } from '@/theme';

const PADDING = SPACE.lg;
const GAP = SPACE.md;

/** All top-level categories as a picture grid; a tile opens the category page. */
export function CatalogScreen() {
  const palette = usePalette();
  const categories = useCategories();
  const pull = usePullRefresh(categories.refetch);
  const { width, fontScale } = useWindowDimensions();
  const columns = fitColumns({
    width,
    padding: PADDING,
    gap: GAP,
    minTile: 96,
    fontScale,
    min: 2,
    max: width >= 600 ? 5 : 3,
  });
  const tile = tileWidth(width, PADDING, GAP, columns);

  return (
    <ScrollView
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
    >
      {/* `data` first: a failed background refetch must not replace tiles that are on screen. */}
      {categories.data !== undefined ? (
        <View style={styles.grid}>
          {categories.data.map((category) => (
            <CategoryTile key={category.id} category={category} width={tile} />
          ))}
        </View>
      ) : categories.isError ? (
        <ErrorState onRetry={() => void categories.refetch()} />
      ) : (
        <SkeletonGroup>
          <View style={styles.grid}>
            {Array.from({ length: columns * 4 }, (_, index) => (
              <CategoryTileSkeleton key={index} width={tile} />
            ))}
          </View>
        </SkeletonGroup>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: PADDING,
    flexGrow: 1,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
    rowGap: SPACE.lg,
  },
});
