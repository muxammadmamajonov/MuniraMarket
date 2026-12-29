import type { ProductSort } from '@muniramarket/contracts';
import { useState } from 'react';

import { useLocale } from '@/state/locale';
import { Chip } from './chip';
import { OptionsSheet } from './options-sheet';

/** Order and "in stock only" of a product list, kept by its screen. */
export function useListTools(defaultSort: ProductSort = 'newest') {
  const [sort, setSort] = useState<ProductSort>(defaultSort);
  const [inStock, setInStock] = useState(false);
  return {
    sort,
    setSort,
    inStock,
    setInStock,
    /** For the request: the API's own default order is left out. */
    query: { inStock, sort: sort === defaultSort ? undefined : sort },
  };
}

/** The two chips that change the list; stand first in a row of chips. */
export function ListTools({
  tools,
  sorts,
}: {
  tools: ReturnType<typeof useListTools>;
  sorts: readonly ProductSort[];
}) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Chip
        label={t.catalog.sort[tools.sort]}
        accessibilityLabel={`${t.catalog.sortLabel}: ${t.catalog.sort[tools.sort]}`}
        icon="sort"
        selected={false}
        onPress={() => setOpen(true)}
      />
      <Chip
        label={t.catalog.inStockOnly}
        selected={tools.inStock}
        onPress={() => tools.setInStock(!tools.inStock)}
      />
      <OptionsSheet
        visible={open}
        title={t.catalog.sortLabel}
        options={sorts.map((value) => ({ value, label: t.catalog.sort[value] }))}
        value={tools.sort}
        onChange={tools.setSort}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
