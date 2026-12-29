import type { CategoryNode } from '@muniramarket/contracts';
import { useCallback, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CatalogSection, CatalogSkeletonSections } from '@/components/catalog-section';
import { Icon } from '@/components/icon';
import { ErrorState } from '@/components/screen-state';
import { SearchEntry } from '@/components/search-entry';
import { SkeletonGroup } from '@/components/skeleton';
import { useCategories } from '@/hooks/use-catalog';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { SPACE, TAP } from '@/theme';

/** The "back to top" button shows once the list is this many screens down. */
const SHOW_TOP_AFTER_SCREENS = 1.5;

/**
 * Every aisle with its shelves. The title and the search stay on top while the list scrolls, which
 * the native header cannot do on both platforms: it is off for this screen (see its layout).
 */
export function CatalogScreen() {
  const palette = usePalette();
  const { t } = useFormat();
  const categories = useCategories();
  const pull = usePullRefresh(categories.refetch);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const list = useRef<FlatList<CategoryNode>>(null);
  const [scrolled, setScrolled] = useState(false);
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) =>
      setScrolled(event.nativeEvent.contentOffset.y > height * SHOW_TOP_AFTER_SCREENS),
    [height],
  );

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + SPACE.xs }]}>
        <Text style={[styles.title, { color: palette.text }]} accessibilityRole="header">
          {t.catalog.title}
        </Text>
        <SearchEntry />
      </View>
      <FlatList
        ref={list}
        data={categories.data ?? []}
        keyExtractor={(aisle) => aisle.id}
        renderItem={({ item }) => <CatalogSection aisle={item} />}
        initialNumToRender={3}
        windowSize={7}
        onScroll={onScroll}
        scrollEventThrottle={100}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={styles.content}
        // `data` first: a failed background refetch must not replace tiles that are on screen.
        ListEmptyComponent={
          categories.isError ? (
            <ErrorState onRetry={() => void categories.refetch()} />
          ) : categories.data === undefined ? (
            <SkeletonGroup>
              <CatalogSkeletonSections />
            </SkeletonGroup>
          ) : undefined
        }
        refreshControl={
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={palette.brandText}
          />
        }
      />
      {scrolled ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.catalog.toTop}
          onPress={() => list.current?.scrollToOffset({ offset: 0, animated: true })}
          style={({ pressed }) => [
            styles.top,
            { backgroundColor: palette.background, borderColor: palette.border },
            pressed && styles.pressed,
          ]}
        >
          <Icon name="arrowUp" size={20} color={palette.text} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    gap: SPACE.sm + 2,
    paddingBottom: SPACE.sm + 2,
  },
  title: {
    paddingHorizontal: SPACE.lg,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  content: {
    flexGrow: 1,
    paddingTop: SPACE.sm,
    // Clear of the tab bar, which floats over the list on iOS.
    paddingBottom: 96,
  },
  top: {
    position: 'absolute',
    right: SPACE.lg,
    bottom: 104,
    width: TAP,
    height: TAP,
    borderRadius: TAP / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 14px rgba(0, 0, 0, 0.16)',
  },
  pressed: {
    opacity: 0.7,
  },
});
