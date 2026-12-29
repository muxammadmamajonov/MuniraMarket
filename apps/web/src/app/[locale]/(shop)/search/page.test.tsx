import type { ProductPage } from '@muniramarket/contracts';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/context';
import { CartProvider } from '@/lib/cart';
import { makeCart, makeProduct } from '@/lib/cart/test-fixtures';
import { TelegramProvider } from '@/lib/telegram';
import SearchPage from './page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/uz',
  notFound: () => {
    throw new Error('not found');
  },
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  useRouter: () => ({ push: vi.fn() }),
}));

const api = vi.hoisted(() => ({ fetchProducts: vi.fn(), fetchCategories: vi.fn() }));
vi.mock('@/lib/api/server', () => api);

const session = vi.hoisted(() => ({
  status: 'authenticated' as 'loading' | 'authenticated' | 'anonymous' | 'error',
  user: { id: 'u1' },
  error: null as unknown,
  apiFetch: vi.fn<(path: string, init?: RequestInit) => Promise<Response>>(),
  retry: vi.fn(),
  startTelegramLogin: vi.fn(),
  logout: vi.fn(),
}));
vi.mock('@/lib/session', () => ({ useSession: () => session }));

function results(items: ProductPage['items']): ProductPage {
  return { items, page: 1, page_size: 20, total: items.length, total_pages: 1 };
}

async function renderSearch(q: string, extra: Record<string, string> = {}) {
  const ui: ReactNode = await SearchPage({
    params: Promise.resolve({ locale: 'uz' }),
    searchParams: Promise.resolve({ q, ...extra }),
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
  session.apiFetch.mockReset();
  session.apiFetch.mockResolvedValue(Response.json(makeCart()));
  api.fetchProducts.mockReset();
  api.fetchCategories.mockReset();
  api.fetchCategories.mockResolvedValue([
    {
      id: 'c1',
      slug: 'meva',
      name_uz: 'Meva',
      name_ru: 'Фрукты',
      image_url: null,
      sort_order: 0,
      children: [],
    },
  ]);
});

describe('search page', () => {
  it('shows an intentional no-results state with a way back', async () => {
    api.fetchProducts.mockResolvedValue(results([]));
    await renderSearch('zzzz');
    expect(screen.getByTestId('empty-panel')).toHaveTextContent('Hech narsa topilmadi');
    expect(screen.getByRole('link', { name: 'Bosh sahifaga' })).toHaveAttribute('href', '/uz');
    // The header's field (wide screens) and the page's own (phones) both keep the query.
    for (const box of screen.getAllByRole('searchbox')) expect(box).toHaveValue('zzzz');
    // A way to keep browsing instead of a dead end.
    expect(screen.getByRole('navigation', { name: 'Kategoriyalar' })).toBeInTheDocument();
  });

  it('passes the in-stock filter to the API and offers to clear it when nothing matches', async () => {
    api.fetchProducts.mockResolvedValue(results([]));
    await renderSearch('olma', { stock: '1', sort: 'price_asc' });
    expect(api.fetchProducts).toHaveBeenCalledWith({
      q: 'olma',
      sort: 'price_asc',
      page: 1,
      inStock: true,
    });
    expect(screen.getByRole('switch', { name: 'Faqat mavjudlari' })).toBeChecked();
    expect(screen.getByTestId('empty-panel')).toHaveTextContent('Hozir mavjud mahsulot yo‘q.');
    expect(screen.getByRole('link', { name: 'Filtrni olib tashlash' })).toHaveAttribute(
      'href',
      '/uz/search?q=olma&sort=price_asc',
    );
  });

  it('survives a category fetch failure', async () => {
    api.fetchCategories.mockRejectedValue(new Error('down'));
    await renderSearch('a');
    expect(screen.getByTestId('empty-panel')).toBeInTheDocument();
  });

  it('shows matching products as cards with cart controls', async () => {
    api.fetchProducts.mockResolvedValue(results([makeProduct()]));
    await renderSearch('olma');
    expect(screen.getAllByTestId('product-tile')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Savatga qo‘shish: Olma' })).toBeInTheDocument();
  });

  it('asks for a longer query instead of calling the API', async () => {
    await renderSearch('a');
    expect(api.fetchProducts).not.toHaveBeenCalled();
    expect(screen.getByTestId('empty-panel')).toHaveTextContent('Kamida 2 ta belgi kiriting.');
  });

  it('opens the last page for a link past the end', async () => {
    api.fetchProducts.mockResolvedValue({ ...results([]), page: 9, total: 30, total_pages: 2 });
    await expect(renderSearch('olma', { page: '9' })).rejects.toThrow(
      'redirect:/uz/search?q=olma&page=2',
    );
  });
});
