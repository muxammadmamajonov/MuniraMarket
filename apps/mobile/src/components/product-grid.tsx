import type { ProductSummary } from '@muniramarket/contracts';
import type { ReactElement } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { fitColumns, tileWidth } from '@/lib/layout';
import { useLocale } from '@/state/locale';
import { SPACE } from '@/theme';
import { Button } from './button';
import { useCartBarSpace } from './cart-bar';
import { ProductCard } from './product-card';
import { ProductCardSkeleton, SkeletonGroup } from './skeleton';

const GAP = SPACE.md;
const PADDING = SPACE.lg;

/** Two columns on phones (one with accessibility text sizes), three on wide screens. */
function useGridColumns() {
  const { width, fontScale } = useWindowDimensions();
  const columns = fitColumns({
    width,
    padding: PADDING,
    gap: GAP,
    minTile: 118,
    fontScale,
    min: 1,
    max: width >= 600 ? 3 : 2,
  });
  return { columns, cardWidth: tileWidth(width, PADDING, GAP, columns) };
}

const keyOf = (item: ProductSummary) => item.id;

/** Columns of product cards with infinite scroll. */
export function ProductGrid({
  items,
  onEndReached,
  loadingMore,
  loadMoreFailed,
  onRetryMore,
  header,
  empty,
  refreshing,
  onRefresh,
}: {
  items: ProductSummary[];
  onEndReached: () => void;
  loadingMore: boolean;
  /** The next page failed: the list ends with a retry button instead of stopping silently. */
  loadMoreFailed: boolean;
  onRetryMore: () => void;
  header?: ReactElement;
  empty?: ReactElement;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const palette = usePalette();
  const { t } = useLocale();
  const { columns, cardWidth } = useGridColumns();
  const cartBar = useCartBarSpace();

  return (
    <FlatList
      key={columns}
      data={items}
      numColumns={columns}
      keyExtractor={keyOf}
      renderItem={({ item }) => <ProductCard product={item} width={cardWidth} />}
      columnWrapperStyle={columns > 1 ? styles.row : undefined}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      onEndReached={onEndReached}
      onEndReachedThreshold={0.6}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ListFooterComponent={
        <View style={[styles.footer, { marginBottom: cartBar }]}>
          {loadingMore ? (
            <ActivityIndicator color={palette.brandText} accessibilityLabel={t.common.loading} />
          ) : loadMoreFailed ? (
            <>
              <Text style={[styles.footerText, { color: palette.textMuted }]}>
                {t.errors.title}
              </Text>
              <Button title={t.errors.retry} variant="secondary" onPress={onRetryMore} />
            </>
          ) : null}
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

/** First screenful of the grid while it loads; goes in the `empty` slot, inside its padding. */
export function ProductGridSkeleton() {
  const { columns, cardWidth } = useGridColumns();
  return (
    <SkeletonGroup>
      <View style={styles.skeleton}>
        {Array.from({ length: columns * 3 }, (_, index) => (
          <ProductCardSkeleton key={index} width={cardWidth} />
        ))}
      </View>
    </SkeletonGroup>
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
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.md,
    paddingBottom: SPACE.lg,
  },
  footerText: {
    fontSize: 15,
    textAlign: 'center',
  },
  skeleton: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: GAP,
    rowGap: SPACE.xl,
  },
});
