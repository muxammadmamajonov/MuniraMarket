import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { CartBar } from '@/components/cart-bar';
import { CategoryRail } from '@/components/category-rail';
import { FollowRow } from '@/components/follow-row';
import { Icon } from '@/components/icon';
import { ListTools, useListTools } from '@/components/list-tools';
import { ProductGrid, ProductGridSkeleton } from '@/components/product-grid';
import { ErrorState, MessageState } from '@/components/screen-state';
import { useAnnounce } from '@/hooks/use-announce';
import { useCategories, useProductList } from '@/hooks/use-catalog';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { SEARCH_SORTS } from '@/lib/catalog';
import { RADIUS, SPACE, TAP } from '@/theme';

const MIN_QUERY_LENGTH = 2;
/** The API refuses longer queries, which would look like a connection error. */
const MAX_QUERY_LENGTH = 100;
const DEBOUNCE_MS = 350;

export function SearchScreen() {
  const palette = usePalette();
  const { t, message } = useFormat();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const ready = query.length >= MIN_QUERY_LENGTH;
  const tools = useListTools('relevance');
  const list = useProductList({ q: query, ...tools.query }, ready);
  const categories = useCategories().data;
  const count =
    ready && list.total !== null && list.total > 0
      ? message(t.catalog.count, { count: list.total })
      : null;
  useAnnounce(count);

  /** Without a result, or before a search, the aisles are the other way to a product. */
  const aisles = categories !== undefined && (
    <CategoryRail
      categories={categories}
      onSelect={({ slug }) => router.push({ pathname: '/category/[slug]', params: { slug } })}
    />
  );

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View style={styles.inputWrap}>
        <View style={[styles.input, { backgroundColor: palette.surface }]}>
          <Icon name="search" size={20} color={palette.textMuted} />
          <TextInput
            ref={input}
            // No `value`: React would write an older text back while the shopper types fast, and
            // the letters after the first one got lost. `text` only follows the field.
            onChangeText={setText}
            onSubmitEditing={() => setQuery(text.trim())}
            placeholder={t.search.placeholder}
            placeholderTextColor={palette.textMuted}
            autoFocus
            maxLength={MAX_QUERY_LENGTH}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="never"
            accessibilityLabel={t.search.title}
            style={[styles.field, { color: palette.text }]}
            selectionColor={palette.brandText}
          />
          {text !== '' && (
            <Pressable
              onPress={() => {
                input.current?.clear();
                setText('');
                setQuery('');
              }}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={t.search.clear}
            >
              <Icon name="clear" size={20} color={palette.textMuted} />
            </Pressable>
          )}
        </View>
      </View>
      {ready ? (
        <ProductGrid
          items={list.items}
          loadingMore={list.isFetchingNextPage}
          loadMoreFailed={list.isFetchNextPageError}
          onRetryMore={() => void list.fetchNextPage()}
          onEndReached={list.loadMore}
          header={
            count === null && !tools.inStock ? undefined : (
              <View style={styles.header}>
                <FollowRow entries={[]} lead={<ListTools tools={tools} sorts={SEARCH_SORTS} />} />
                <Text style={[styles.count, { color: palette.textMuted }]}>{count ?? ' '}</Text>
              </View>
            )
          }
          empty={
            list.isPending ? (
              <ProductGridSkeleton />
            ) : (
              // Not stretched to the screen height: centred, it would sit behind the keyboard.
              <View>
                {list.isError ? (
                  <ErrorState onRetry={() => void list.refetch()} />
                ) : tools.inStock ? (
                  <MessageState
                    icon="search"
                    title={t.feedback.noneInStock}
                    action={{ title: t.feedback.showAll, onPress: () => tools.setInStock(false) }}
                    announce
                  />
                ) : (
                  <>
                    <MessageState
                      icon="search"
                      title={message(t.search.empty, { query })}
                      action={{
                        title: t.cart.goToCatalog,
                        onPress: () => router.navigate('/catalog'),
                      }}
                      announce
                    />
                    <View style={styles.bleed}>{aisles}</View>
                  </>
                )}
              </View>
            )
          }
        />
      ) : (
        <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
          {aisles}
          <MessageState icon="search" title={t.search.hint} />
        </ScrollView>
      )}
      <CartBar />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  inputWrap: {
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.sm,
  },
  input: {
    minHeight: TAP,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingHorizontal: SPACE.md,
  },
  header: {
    marginHorizontal: -SPACE.lg,
    gap: SPACE.md,
  },
  /** The grid's own side padding is not for rows that run off the screen. */
  bleed: {
    marginHorizontal: -SPACE.lg,
  },
  count: {
    paddingHorizontal: SPACE.lg,
    fontSize: 13,
  },
  field: {
    flex: 1,
    fontSize: 16,
    paddingVertical: SPACE.sm,
  },
});
