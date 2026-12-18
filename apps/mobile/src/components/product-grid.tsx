import type { ProductSummary } from '@muniramarket/contracts';
import type { ReactElement } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View, useWindowDimensions } from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { SPACE } from '@/theme';
import { ProductCard } from './product-card';

const GAP = SPACE.md;
const PADDING = SPACE.lg;

/** Two (or three on wide screens) columns of product cards with infinite scroll. */
export function ProductGrid({
  items,
  onEndReached,
  loadingMore,
  header,
  empty,
  refreshing,
  onRefresh,
}: {
  items: ProductSummary[];
  onEndReached: () => void;
  loadingMore: boolean;
  header?: ReactElement;
  empty?: ReactElement;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const palette = usePalette();
  const { width } = useWindowDimensions();
  const columns = width >= 600 ? 3 : 2;
  const cardWidth = Math.floor((width - PADDING * 2 - GAP * (columns - 1)) / columns);

  return (
    <FlatList
      key={columns}
      data={items}
      numColumns={columns}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <ProductCard product={item} width={cardWidth} />}
      columnWrapperStyle={styles.row}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      onEndReached={onEndReached}
      onEndReachedThreshold={0.6}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ListFooterComponent={
        <View style={styles.footer}>
          {loadingMore && <ActivityIndicator color={palette.brandText} />}
        </View>
      }
      refreshing={refreshing}
      onRefresh={onRefresh}
      initialNumToRender={8}
      windowSize={7}
      removeClippedSubviews
      style={{ backgroundColor: palette.background }}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: PADDING,
    paddingTop: SPACE.sm,
    rowGap: SPACE.xl,
    flexGrow: 1,
  },
  row: {
    gap: GAP,
  },
  footer: {
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
