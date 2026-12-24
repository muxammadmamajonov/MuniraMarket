import type { ProductPage } from '@muniramarket/contracts';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/context';
import { CartProvider } from '@/lib/cart';
import { makeCart, makeProduct } from '@/lib/cart/test-fixtures';
import { TelegramProvider } from '@/lib/telegram';
import DealsPage from './page';

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('not found');
  },
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/uz/deals',
  useSearchParams: () => new URLSearchParams(),
}));

const api = vi.hoisted(() => ({ fetchProducts: vi.fn() }));
vi.mock('@/lib/api/server', () => api);

const session = vi.hoisted(() => ({
  status: 'authenticated' as const,
  user: { id: 'u1' },
  error: null as unknown,
  apiFetch: vi.fn<(path: string, init?: RequestInit) => Promise<Response>>(),
  retry: vi.fn(),
  startTelegramLogin: vi.fn(),
  logout: vi.fn(),
}));
vi.mock('@/lib/session', () => ({ useSession: () => session }));

function page(items: ProductPage['items']): ProductPage {
  return { items, page: 1, page_size: 24, total: items.length, total_pages: 1 };
}

async function renderDeals(search: Record<string, string> = {}) {
  const ui: ReactNode = await DealsPage({
    params: Promise.resolve({ locale: 'uz' }),
    searchParams: Promise.resolve(search),
  } as never);
  return render(
    <LocaleProvider locale="uz">
      <TelegramProvider>
        <CartProvider>{ui}</CartProvider>
      </TelegramProvider>
    </LocaleProvider>,
  );
}

beforeEach(() => {
  api.fetchProducts.mockReset();
  session.apiFetch.mockReset();
  session.apiFetch.mockResolvedValue(Response.json(makeCart()));
});

describe('deals page', () => {
  it('lists discounted products with the sort and stock filter from the URL', async () => {
    api.fetchProducts.mockResolvedValue(
      page([makeProduct({ id: 'd1', slug: 'arzon', price_uzs: 8_000, old_price_uzs: 10_000 })]),
    );
    await renderDeals({ sort: 'price_asc', stock: '1' });
    expect(api.fetchProducts).toHaveBeenCalledWith({
      onSale: true,
      sort: 'price_asc',
      page: 1,
      inStock: true,
    });
    expect(screen.getByRole('list', { name: 'Chegirmalar' })).toBeInTheDocument();
    expect(screen.getAllByTestId('product-tile')).toHaveLength(1);
  });

  it('says so and leads to the catalog when there are no discounts', async () => {
    api.fetchProducts.mockResolvedValue(page([]));
    await renderDeals();
    const empty = screen.getByText('Hozircha chegirma yo‘q').closest('section, div') as HTMLElement;
    expect(empty).toBeInTheDocument();
    // The bottom navigation has its own "Katalog" tab; the empty state adds one more way there.
    expect(
      screen.getAllByRole('link', { name: 'Katalog' }).map((link) => link.getAttribute('href')),
    ).toContain('/uz/catalog');
    expect(screen.queryAllByTestId('product-tile')).toHaveLength(0);
  });

  it('says the stock filter is why nothing shows and offers to remove it', async () => {
    api.fetchProducts.mockResolvedValue(page([]));
    await renderDeals({ stock: '1', sort: 'price_asc' });
    expect(screen.getByText('Hozir mavjud mahsulot yo‘q.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Filtrni olib tashlash' })).toHaveAttribute(
      'href',
      '/uz/deals?sort=price_asc',
    );
  });

  it('opens the last page for a link past the end', async () => {
    api.fetchProducts.mockResolvedValue({ ...page([]), page: 9, total: 30, total_pages: 2 });
    await expect(renderDeals({ page: '9' })).rejects.toThrow('redirect:/uz/deals?page=2');
  });
});
