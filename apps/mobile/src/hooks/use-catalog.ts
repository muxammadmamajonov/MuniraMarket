import type { ProductSort, ProductSummary } from '@muniramarket/contracts';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { fetchCategories, fetchProduct, fetchProducts } from '@/lib/api';
import { PAGE_SIZE } from '@/lib/catalog';
import { API_ORIGIN } from '@/lib/config';

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: ({ signal }) => fetchCategories(API_ORIGIN, signal),
    staleTime: 5 * 60_000,
  });
}

/** First products of a category for a home-screen shelf (in stock only). */
export function useShelf(categorySlug: string, size = 12) {
  return useQuery({
    queryKey: ['shelf', categorySlug, size],
    queryFn: ({ signal }) =>
      fetchProducts(
        API_ORIGIN,
        { category: categorySlug, inStock: true, pageSize: size, page: 1 },
        signal,
      ),
    staleTime: 60_000,
  });
}

/** The first discounted products for the home screen (in stock only). */
export function useDeals(size = 12) {
  return useQuery({
    // Under the shelves' key, so that a failure is part of the home screen's one notice.
    queryKey: ['shelf', 'on-sale', size],
    queryFn: ({ signal }) =>
      fetchProducts(API_ORIGIN, { onSale: true, inStock: true, pageSize: size, page: 1 }, signal),
    staleTime: 60_000,
  });
}

export interface ProductListFilter {
  category?: string | undefined;
  q?: string | undefined;
  inStock?: boolean | undefined;
  onSale?: boolean | undefined;
  sort?: ProductSort | undefined;
}

/** Paged product listing for the category and search screens (infinite scroll). */
export function useProductList(filter: ProductListFilter, enabled = true) {
  const query = useInfiniteQuery({
    queryKey: [
      'products',
      filter.category ?? null,
      filter.q ?? null,
      filter.inStock === true,
      filter.onSale === true,
      filter.sort ?? null,
    ],
    queryFn: ({ pageParam, signal }) =>
      fetchProducts(API_ORIGIN, { ...filter, page: pageParam, pageSize: PAGE_SIZE }, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.total_pages ? last.page + 1 : undefined),
    enabled,
    staleTime: 60_000,
  });

  // The same product can move between pages while the shopper scrolls (stock changes);
  // de-duplicate so list keys stay unique.
  const seen = new Set<string>();
  const items: ProductSummary[] = [];
  for (const page of query.data?.pages ?? []) {
    for (const product of page.items) {
      if (seen.has(product.id)) continue;
      seen.add(product.id);
      items.push(product);
    }
  }
  const total = query.data?.pages[0]?.total ?? null;
  /**
   * For the list's `onEndReached`. After a failed page only the retry button asks again: the
   * button changes the list height, which fires `onEndReached` and would repeat the request forever.
   */
  const loadMore = () => {
    if (query.hasNextPage && !query.isFetchingNextPage && !query.isFetchNextPageError) {
      void query.fetchNextPage();
    }
  };
  return { ...query, items, total, loadMore };
}

export function useProduct(slug: string) {
  return useQuery({
    queryKey: ['product', slug],
    queryFn: ({ signal }) => fetchProduct(API_ORIGIN, slug, signal),
    staleTime: 30_000,
  });
}
