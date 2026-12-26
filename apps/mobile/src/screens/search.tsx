import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProductGrid, ProductGridSkeleton } from '@/components/product-grid';
import { ErrorState, MessageState } from '@/components/screen-state';
import { useAnnounce } from '@/hooks/use-announce';
import { useProductList } from '@/hooks/use-catalog';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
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
  const list = useProductList({ q: query }, ready);
  const count =
    ready && list.total !== null && list.total > 0
      ? message(t.catalog.count, { count: list.total })
      : null;
  useAnnounce(count);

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
            count === null ? undefined : (
              <Text style={[styles.count, { color: palette.textMuted }]}>{count}</Text>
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
                ) : (
                  <MessageState
                    icon="search"
                    title={message(t.search.empty, { query })}
                    action={{
                      title: t.cart.goToCatalog,
                      onPress: () => router.navigate('/catalog'),
                    }}
                    announce
                  />
                )}
              </View>
            )
          }
        />
      ) : (
        <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
          <MessageState icon="search" title={t.search.hint} />
        </ScrollView>
      )}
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
  count: {
    fontSize: 13,
  },
  field: {
    flex: 1,
    fontSize: 16,
    paddingVertical: SPACE.sm,
  },
});
