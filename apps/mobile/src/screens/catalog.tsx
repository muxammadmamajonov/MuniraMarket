import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { CategoryTile } from '@/components/category-tile';
import { ErrorState, LoadingState } from '@/components/screen-state';
import { useCategories } from '@/hooks/use-catalog';
import { usePalette } from '@/hooks/use-palette';
import { SPACE } from '@/theme';

const PADDING = SPACE.lg;
const GAP = SPACE.md;

/** All top-level categories as a picture grid; a tile opens the category page. */
export function CatalogScreen() {
  const palette = usePalette();
  const categories = useCategories();
  const { width } = useWindowDimensions();
  const columns = width >= 600 ? 5 : 3;
  const tileWidth = Math.floor((width - PADDING * 2 - GAP * (columns - 1)) / columns);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
    >
      {categories.isPending ? (
        <LoadingState />
      ) : categories.isError ? (
        <ErrorState onRetry={() => void categories.refetch()} />
      ) : (
        <View style={styles.grid}>
          {categories.data.map((category) => (
            <CategoryTile key={category.id} category={category} width={tileWidth} />
          ))}
        </View>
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
