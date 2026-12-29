import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '@/lib/api/errors';

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => request.headers }));

const api = vi.hoisted(() => ({
  fetchProduct: vi.fn(),
  fetchCategories: vi.fn(),
  fetchProducts: vi.fn(),
}));
vi.mock('@/lib/api/server', () => api);

const { default: ProductPage } = await import('./[locale]/p/[slug]/page');
const { default: CategoryPage } = await import('./[locale]/c/[slug]/page');
const { default: UnknownPage } = await import('./[locale]/[...rest]/page');
const { generateMetadata } = await import('./[locale]/not-found');

const NOT_FOUND = 'NEXT_HTTP_ERROR_FALLBACK;404';
const props = (slug: string, query: Record<string, string> = {}) => ({
  params: Promise.resolve({ locale: 'uz', slug }),
  searchParams: Promise.resolve(query),
});

beforeEach(() => {
  request.headers = new Headers({ 'sec-fetch-dest': 'document' });
  api.fetchProduct.mockReset().mockResolvedValue(null);
  api.fetchCategories.mockReset().mockResolvedValue([]);
  api.fetchProducts
    .mockReset()
    .mockRejectedValue(
      new ApiRequestError({ status: 404, code: 'category_not_found', message: 'x' }),
    );
});

// A page inside a `loading.tsx` boundary has already answered 200 when it calls `notFound()`.
describe('the status of a missing page', () => {
  it.each(['.', 'p', 'p/[slug]', 'c', 'c/[slug]', '[...rest]'])(
    'has no loading boundary above it (%s)',
    (segment) => {
      const folder = join(import.meta.dirname, '[locale]', segment);
      expect(existsSync(folder)).toBe(true);
      expect(existsSync(join(folder, 'loading.tsx'))).toBe(false);
    },
  );

  it('is decided before anything is sent for an unknown product', async () => {
    await expect(ProductPage(props('nope') as never)).rejects.toThrow(NOT_FOUND);
  });

  it('is decided before anything is sent for an unknown category', async () => {
    await expect(CategoryPage(props('nope') as never)).rejects.toThrow(NOT_FOUND);
  });

  it('treats a client that sends no fetch metadata (crawlers, curl) as a page load', async () => {
    request.headers = new Headers();
    await expect(ProductPage(props('nope') as never)).rejects.toThrow(NOT_FOUND);
    await expect(CategoryPage(props('nope') as never)).rejects.toThrow(NOT_FOUND);
  });

  it('sends a category link past the end to the last page', async () => {
    api.fetchCategories.mockResolvedValue([
      { id: 'c1', slug: 'meva', name_uz: 'Meva', name_ru: 'Фрукты', name_en: null, children: [] },
    ]);
    api.fetchProducts
      .mockReset()
      .mockResolvedValue({ items: [], page: 9, page_size: 24, total: 30, total_pages: 2 });
    await expect(CategoryPage(props('meva', { page: '9' }) as never)).rejects.toMatchObject({
      digest: expect.stringContaining('/uz/c/meva?page=2'),
    });
  });

  it('is a 404 for any other unknown URL', () => {
    expect(() => UnknownPage()).toThrow(NOT_FOUND);
  });

  it('names the page in the title', async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: 'uz' }) });
    expect(metadata.title).toBe('Topilmadi · MuniraMarket');
  });
});

describe('navigation inside the shop', () => {
  it('shows the skeleton at once instead of waiting for the product or the category', async () => {
    request.headers = new Headers({ 'sec-fetch-dest': 'empty' });
    api.fetchProduct.mockReturnValue(new Promise(() => undefined));
    api.fetchCategories.mockReturnValue(new Promise(() => undefined));
    for (const page of [ProductPage(props('x') as never), CategoryPage(props('x') as never)]) {
      const element = (await page) as ReactElement<{ fallback: ReactElement }>;
      expect(element.props.fallback).toBeTruthy();
    }
  });
});
