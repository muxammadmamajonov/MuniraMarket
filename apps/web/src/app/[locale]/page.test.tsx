import type { CategoryNode, ProductPage } from '@muniramarket/contracts';
import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/context';
import { CartProvider } from '@/lib/cart';
import { makeCart, makeProduct } from '@/lib/cart/test-fixtures';
import { ADDRESS_STORAGE_ITEM, resetDeliveryAddressMemory } from '@/lib/address/storage';
import { TelegramProvider } from '@/lib/telegram';
import HomePage from './page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/uz',
  notFound: () => {
    throw new Error('not found');
  },
  useRouter: () => ({ push: vi.fn() }),
}));

const api = vi.hoisted(() => ({
  fetchCategories: vi.fn(),
  fetchShelf: vi.fn(),
  fetchDeals: vi.fn(),
}));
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

function category(id: string, slug: string, name: string): CategoryNode {
  return {
    id,
    slug,
    name_uz: name,
    name_ru: name,
    name_en: null,
    image_url: null,
    sort_order: 0,
    children: [],
  };
}

function page(items: ProductPage['items']): ProductPage {
  return { items, page: 1, page_size: 24, total: items.length, total_pages: 1 };
}

function goods(count: number): ProductPage['items'] {
  return Array.from({ length: count }, (_, n) =>
    makeProduct({ id: `p${n}`, slug: `demo-${n}`, name_uz: `Mahsulot ${n}` }),
  );
}

async function renderHome(locale: 'uz' | 'ru' = 'uz') {
  const ui: ReactNode = await HomePage({ params: Promise.resolve({ locale }) } as never);
  return render(
    <LocaleProvider locale={locale}>
      <TelegramProvider>
        <CartProvider>{ui}</CartProvider>
      </TelegramProvider>
    </LocaleProvider>,
  );
}

beforeEach(() => {
  session.status = 'authenticated';
  session.apiFetch.mockReset();
  session.apiFetch.mockResolvedValue(Response.json(makeCart()));
  api.fetchCategories.mockReset();
  api.fetchShelf.mockReset();
  api.fetchDeals.mockReset();
  api.fetchDeals.mockResolvedValue(page([]));
  window.localStorage.clear();
  resetDeliveryAddressMemory();
});

describe('home page', () => {
  it('has the address, search, category tiles, the delivery note and a shelf per category', async () => {
    api.fetchCategories.mockResolvedValue([
      category('c1', 'meva', 'Meva'),
      category('c2', 'sabzavot', 'Sabzavot'),
    ]);
    api.fetchShelf.mockResolvedValue(page(goods(4)));
    await renderHome();

    expect(screen.getByRole('heading', { level: 1, name: 'MuniraMarket' })).toBeInTheDocument();
    // One search in the header (wide screens) and one under the address (phones).
    const searches = screen.getAllByRole('search', { name: 'Mahsulot qidirish' });
    expect(searches).toHaveLength(2);
    const search = searches[1] as HTMLElement;
    const input = within(search).getByRole('searchbox');
    expect(input).toHaveAttribute('type', 'text');
    expect(input).toHaveAttribute('enterkeyhint', 'search');

    const tiles = screen.getByRole('navigation', { name: 'Kategoriyalar' });
    expect(
      within(tiles)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/uz/c/meva', '/uz/c/sabzavot']);

    // The address comes first and does not block the catalog below it.
    const address = screen.getByTestId('delivery-address');
    expect(address).toHaveAttribute('data-state', 'unset');
    expect(address).toHaveTextContent('Yetkazish manzilini tanlang');
    expect(address.compareDocumentPosition(search)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByTestId('delivery-info')).toHaveTextContent('To‘lov yetkazilganda');

    const shelf = screen.getByRole('list', { name: 'Meva' });
    expect(within(shelf).getAllByTestId('product-tile')).toHaveLength(4);
    expect(screen.getByRole('link', { name: 'Hammasi: Meva' })).toHaveAttribute(
      'href',
      '/uz/c/meva',
    );
    expect(api.fetchShelf.mock.calls).toEqual([['meva'], ['sabzavot']]);
  });

  it('puts a deals shelf first only when there are real discounts', async () => {
    api.fetchCategories.mockResolvedValue([category('c1', 'meva', 'Meva')]);
    api.fetchShelf.mockResolvedValue(page(goods(4)));
    api.fetchDeals.mockResolvedValue(
      page([makeProduct({ id: 'd1', slug: 'arzon', price_uzs: 8_000, old_price_uzs: 10_000 })]),
    );
    const { unmount } = await renderHome();

    const shelves = screen.getAllByTestId('product-shelf');
    expect(shelves[0]).toHaveAttribute('data-accent');
    expect(within(shelves[0] as HTMLElement).getByRole('heading')).toHaveTextContent('Chegirmalar');
    expect(screen.getByRole('link', { name: 'Hammasi: Chegirmalar' })).toHaveAttribute(
      'href',
      '/uz/deals',
    );
    unmount();

    // No discounts, or the call fails: no deals shelf at all, the rest of the page is unchanged.
    api.fetchDeals.mockResolvedValue(page([]));
    const second = await renderHome();
    expect(screen.queryByRole('heading', { name: 'Chegirmalar' })).not.toBeInTheDocument();
    second.unmount();
    api.fetchDeals.mockRejectedValue(new Error('down'));
    await renderHome();
    expect(screen.queryByRole('heading', { name: 'Chegirmalar' })).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Meva' })).toBeInTheDocument();
  });

  it('asks for at most eight shelves, however many categories there are', async () => {
    api.fetchCategories.mockResolvedValue(
      Array.from({ length: 14 }, (_, n) => category(`c${n}`, `bolim-${n}`, `Bo‘lim ${n}`)),
    );
    api.fetchShelf.mockResolvedValue(page(goods(3)));
    await renderHome();
    expect(api.fetchShelf).toHaveBeenCalledTimes(8);
    expect(screen.getAllByTestId('product-shelf')).toHaveLength(8);
    // Phones show eight tiles and one that leads to the rest.
    expect(screen.getByTestId('catalog-all')).toHaveAttribute('href', '/uz/catalog');
  });

  it('leaves out a shelf that failed to load or is nearly empty', async () => {
    api.fetchCategories.mockResolvedValue([
      category('c1', 'meva', 'Meva'),
      category('c2', 'non', 'Non'),
      category('c3', 'sut', 'Sut'),
    ]);
    api.fetchShelf.mockImplementation((slug: string) =>
      slug === 'meva'
        ? Promise.reject(new Error('down'))
        : Promise.resolve(page(goods(slug === 'non' ? 2 : 3))),
    );
    await renderHome();
    expect(screen.getAllByTestId('product-shelf')).toHaveLength(1);
    expect(screen.getByRole('list', { name: 'Sut' })).toBeInTheDocument();
    expect(screen.getAllByTestId('catalog-category')).toHaveLength(3);
  });

  it('shows an intentional empty state when there are no categories', async () => {
    api.fetchCategories.mockResolvedValue([]);
    api.fetchShelf.mockResolvedValue(page([]));
    await renderHome();
    expect(screen.getByTestId('empty-panel')).toHaveTextContent('Katalog hozircha bo‘sh');
    expect(screen.getByTestId('empty-panel')).toHaveTextContent(
      'Mahsulotlar tez orada qo‘shiladi.',
    );
    expect(screen.queryByTestId('product-shelf')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Kategoriyalar' })).not.toBeInTheDocument();
    // The search stays usable.
    expect(screen.getAllByRole('search')).toHaveLength(2);
  });

  it('is localized', async () => {
    api.fetchCategories.mockResolvedValue([]);
    api.fetchShelf.mockResolvedValue(page([]));
    await renderHome('ru');
    expect(screen.getByTestId('empty-panel')).toHaveTextContent('Каталог пока пуст');
    expect(screen.getByTestId('delivery-address')).toHaveTextContent('Выберите адрес доставки');
  });

  it('shows the saved delivery address above the catalog', async () => {
    window.localStorage.setItem(
      ADDRESS_STORAGE_ITEM,
      JSON.stringify({
        lat: 41.311081,
        lon: 69.240562,
        street: 'Amir Temur ko‘chasi',
        house: '15',
        apartment: '4',
      }),
    );
    api.fetchCategories.mockResolvedValue([category('c1', 'meva', 'Meva')]);
    api.fetchShelf.mockResolvedValue(page(goods(3)));
    await renderHome();
    expect(screen.getByTestId('delivery-address')).toHaveAttribute('data-state', 'set');
    expect(screen.getByTestId('delivery-address-line')).toHaveTextContent(
      'Amir Temur ko‘chasi, 15, 4-xonadon',
    );
    expect(screen.getByRole('list', { name: 'Meva' })).toBeInTheDocument();
  });
});
