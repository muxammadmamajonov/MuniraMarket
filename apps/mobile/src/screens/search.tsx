import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProductGrid } from '@/components/product-grid';
import { ErrorState, LoadingState, MessageState } from '@/components/screen-state';
import { useProductList } from '@/hooks/use-catalog';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { RADIUS, SPACE, TAP } from '@/theme';

const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 350;

export function SearchScreen() {
  const palette = usePalette();
  const { t, message } = useFormat();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const ready = query.length >= MIN_QUERY_LENGTH;
  const list = useProductList({ q: query }, ready);

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View style={styles.inputWrap}>
        <View style={[styles.input, { backgroundColor: palette.surface }]}>
          <Icon name="search" size={20} color={palette.textMuted} />
          <TextInput
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => setQuery(text.trim())}
            placeholder={t.search.placeholder}
            placeholderTextColor={palette.textMuted}
            autoFocus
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
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
          }}
          empty={
            list.isPending ? (
              <LoadingState />
            ) : list.isError ? (
              <ErrorState onRetry={() => void list.refetch()} />
            ) : (
              <MessageState icon="search" title={message(t.search.empty, { query })} />
            )
          }
        />
      ) : (
        <MessageState icon="search" title={t.search.hint} />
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
  field: {
    flex: 1,
    fontSize: 16,
    paddingVertical: SPACE.sm,
  },
});
