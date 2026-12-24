import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiError,
  installFakeApi,
  json,
  renderAdmin,
  sessionHandler,
  type FakeHandler,
} from '@/test-utils/fake-api';
import { chooseOption } from '@/test-utils/select';
import { IDS, category, product, subcategory } from '@/test-utils/fixtures';
import { setLocation, useRouter } from '@/test-utils/navigation';
import { ProductFormView } from './product-form';

vi.mock('next/navigation', async () => await import('@/test-utils/navigation'));

beforeEach(() => setLocation(`/ru/catalog/products/${IDS.product}`));
afterEach(() => vi.unstubAllGlobals());

const categories: FakeHandler = (call) =>
  call.path === '/api/v1/admin/categories'
    ? json({ items: [category(), subcategory()] })
    : undefined;
const getProduct =
  (value = product()): FakeHandler =>
  (call) =>
    call.method === 'GET' && call.path === `/api/v1/admin/products/${IDS.product}`
      ? json(value)
      : undefined;

const STAMP = product().updated_at;
const patches = (api: ReturnType<typeof installFakeApi>) =>
  api.calls.filter((call) => call.method === 'PATCH').map((call) => call.body);

const type = (testId: string, value: string) =>
  fireEvent.change(screen.getByTestId(testId), { target: { value } });

describe('ProductFormView: edit', () => {
  it('maps a 422 to the right field, with an accessible error, and keeps what was typed', async () => {
    const api = installFakeApi(sessionHandler('admin'), categories, getProduct(), (call) =>
      call.method === 'PATCH'
        ? json(
            {
              error: {
                code: 'validation_error',
                message: 'x',
                details: [
                  {
                    loc: ['body', 'price_uzs'],
                    msg: 'Input should be less than or equal to 1000000000000',
                  },
                  { loc: ['body', 'image_url'], msg: 'must use https' },
                ],
              },
            },
            { status: 422 },
          )
        : undefined,
    );
    renderAdmin(<ProductFormView id={IDS.product} />);
    const price = await screen.findByTestId('price-input');
    expect(price).toHaveValue('30000');

    fireEvent.change(price, { target: { value: '31000' } });
    fireEvent.click(screen.getByTestId('save-button'));

    const message = await screen.findByText('Целое число от 0 до 1 000 000 000 000.');
    expect(price).toHaveAttribute('aria-invalid', 'true');
    expect(price.getAttribute('aria-describedby')).toContain(message.id);
    // The image field gets its own message; untouched fields stay valid.
    expect(screen.getByTestId('product-image-url')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('stock-input')).toHaveAttribute('aria-invalid', 'false');
    expect(price).toHaveValue('31000');
    // Only the changed field was sent, with the CSRF token.
    const patch = api.calls.find((call) => call.method === 'PATCH');
    expect(patch?.body).toEqual({ price_uzs: 31000, expected_updated_at: STAMP });
    expect(patch?.headers.get('x-csrf-token')).toBe('csrf-1');

    // Editing a rejected field clears its server error.
    fireEvent.change(price, { target: { value: '32000' } });
    expect(price).toHaveAttribute('aria-invalid', 'false');
  });

  it('checks the rules client-side first and sends nothing when they fail', async () => {
    const api = installFakeApi(sessionHandler('admin'), categories, getProduct());
    renderAdmin(<ProductFormView id={IDS.product} />);
    await screen.findByTestId('price-input');
    type('price-input', '12.5');
    type('old-price-input', '100');
    type('product-name-uz', '');
    fireEvent.click(screen.getByTestId('save-button'));

    expect(await screen.findAllByText('Обязательное поле.')).toHaveLength(1);
    expect(screen.getByTestId('price-input')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('product-name-uz')).toHaveAttribute('aria-invalid', 'true');
    expect(api.calls.filter((call) => call.method === 'PATCH')).toHaveLength(0);
    // Focus moves to the first problem.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('product-name-uz')));
  });

  it.each([
    ['sku_taken', 'product-sku', 'Этот артикул (SKU) уже используется. Введите другой.'],
    ['slug_taken', 'product-slug', 'Этот slug занят. Выберите другой.'],
  ])('shows %s next to the field it belongs to', async (code, testId, text) => {
    installFakeApi(sessionHandler('admin'), categories, getProduct(), (call) =>
      call.method === 'PATCH' ? apiError(409, code) : undefined,
    );
    renderAdmin(<ProductFormView id={IDS.product} />);
    await screen.findByTestId('price-input');
    type('stock-input', '1');
    fireEvent.click(screen.getByTestId('save-button'));
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByTestId(testId)).toHaveAttribute('aria-invalid', 'true');
  });

  it('sends null to clear an optional value (empty stock = untracked)', async () => {
    const api = installFakeApi(sessionHandler('admin'), categories, getProduct(), (call) =>
      call.method === 'PATCH' ? json(product({ stock_quantity: null })) : undefined,
    );
    renderAdmin(<ProductFormView id={IDS.product} />);
    await screen.findByTestId('price-input');
    type('stock-input', '');
    fireEvent.click(screen.getByTestId('save-button'));
    expect(await screen.findByText('Товар сохранён.')).toBeInTheDocument();
    expect(api.calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      stock_quantity: null,
      expected_updated_at: STAMP,
    });
  });

  it('archives only after confirmation, explaining it is not a hard delete', async () => {
    const api = installFakeApi(sessionHandler('admin'), categories, getProduct(), (call) =>
      call.method === 'DELETE'
        ? json(product({ archived_at: '2026-10-31T10:00:00Z', is_active: false }))
        : undefined,
    );
    renderAdmin(<ProductFormView id={IDS.product} />);
    fireEvent.click(await screen.findByTestId('archive-product'));
    const dialog = await screen.findByRole('dialog', { name: 'Архивировать товар' });
    expect(dialog).toHaveTextContent('Это не удаление');
    expect(api.calls.filter((call) => call.method === 'DELETE')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('confirm-action'));
    expect(await screen.findByText(/Товар в архиве\. Чтобы редактировать/)).toBeInTheDocument();
    expect(screen.queryByTestId('save-button')).not.toBeInTheDocument();
    expect(screen.getByTestId('restore-product')).toBeInTheDocument();
  });

  it('shows "not found" for an unknown product', async () => {
    installFakeApi(sessionHandler('admin'), categories, (call) =>
      call.path.startsWith('/api/v1/admin/products/')
        ? apiError(404, 'product_not_found')
        : undefined,
    );
    renderAdmin(<ProductFormView id={IDS.product} />);
    expect(await screen.findByText('Товар не найден')).toBeInTheDocument();
  });
});

describe('ProductFormView: goods the till manages', () => {
  it('shows the price and stock read-only with a note, and never sends them', async () => {
    const managed = product({ managed_by_pos: true });
    const api = installFakeApi(sessionHandler('admin'), categories, getProduct(managed), (call) =>
      call.method === 'PATCH' ? json(managed) : undefined,
    );
    renderAdmin(<ProductFormView id={IDS.product} />);
    const price = await screen.findByTestId('price-input');
    expect(price).toHaveAttribute('readonly');
    expect(screen.getByTestId('stock-input')).toHaveAttribute('readonly');
    expect(price).toHaveAccessibleDescription(/Приходит из кассы \(YesPOS\)/);
    expect(screen.getByTestId('safety-stock-input')).not.toHaveAttribute('readonly');

    type('safety-stock-input', '3');
    fireEvent.click(screen.getByTestId('save-button'));
    await screen.findByText('Товар сохранён.');
    expect(patches(api)).toEqual([{ safety_stock: 3, expected_updated_at: STAMP }]);
  });

  it('puts a held product back on sale and keeps what was typed', async () => {
    const held = product({ managed_by_pos: true, out_of_stock_hold: true, stock_quantity: 0 });
    const api = installFakeApi(sessionHandler('admin'), categories, getProduct(held), (call) =>
      call.method === 'PATCH'
        ? json(
            product({
              managed_by_pos: true,
              stock_quantity: 18,
              updated_at: '2026-11-01T00:00:00Z',
            }),
          )
        : undefined,
    );
    renderAdmin(<ProductFormView id={IDS.product} />);
    expect(await screen.findByTestId('stock-hold')).toHaveTextContent('Товар снят с продажи');
    type('product-name-uz', 'Qizil olma');
    fireEvent.click(screen.getByTestId('lift-hold'));
    expect(await screen.findByText(/Товар снова в продаже/)).toBeInTheDocument();
    expect(patches(api)).toEqual([{ clear_stock_hold: true }]);
    expect(screen.queryByTestId('stock-hold')).not.toBeInTheDocument();
    expect(screen.getByTestId('stock-input')).toHaveValue('18');
    expect(screen.getByTestId('product-name-uz')).toHaveValue('Qizil olma');
  });

  it('says so when the till has none left either', async () => {
    const held = product({ managed_by_pos: true, out_of_stock_hold: true, stock_quantity: 0 });
    installFakeApi(sessionHandler('admin'), categories, getProduct(held), (call) =>
      call.method === 'PATCH' ? json({ ...held, out_of_stock_hold: false }) : undefined,
    );
    renderAdmin(<ProductFormView id={IDS.product} />);
    fireEvent.click(await screen.findByTestId('lift-hold'));
    expect(await screen.findByText(/в кассе сейчас остаток 0/)).toBeInTheDocument();
  });
});

describe('ProductFormView: somebody else saved first', () => {
  const NEWER = '2026-11-01T00:00:00Z';
  /** The first PATCH meets a newer product; the one that names the new stamp is accepted. */
  const setup = (fresh: ReturnType<typeof product>) => {
    let loads = 0;
    return installFakeApi(sessionHandler('admin'), categories, (call) => {
      if (call.path !== `/api/v1/admin/products/${IDS.product}`) return undefined;
      if (call.method === 'GET') return json(loads++ === 0 ? product() : fresh);
      const { expected_updated_at: expected, ...changes } = call.body as Record<string, unknown>;
      return expected === NEWER ? json({ ...fresh, ...changes }) : apiError(409, 'product_changed');
    });
  };

  it('saves on top of a change to other fields without bothering the admin', async () => {
    const api = setup(product({ stock_quantity: 20, updated_at: NEWER }));
    renderAdmin(<ProductFormView id={IDS.product} />);
    await screen.findByTestId('price-input');
    type('price-input', '31000');
    fireEvent.click(screen.getByTestId('save-button'));
    expect(await screen.findByText('Товар сохранён.')).toBeInTheDocument();
    expect(patches(api)).toEqual([
      { price_uzs: 31000, expected_updated_at: STAMP },
      { price_uzs: 31000, expected_updated_at: NEWER },
    ]);
    expect(screen.getByTestId('stock-input')).toHaveValue('20');
  });

  it('asks before overwriting a field both changed, keeping the typed value', async () => {
    const api = setup(product({ price_uzs: 29_000, updated_at: NEWER }));
    renderAdmin(<ProductFormView id={IDS.product} />);
    await screen.findByTestId('price-input');
    type('price-input', '31000');
    fireEvent.click(screen.getByTestId('save-button'));
    const warning = await screen.findByTestId('product-conflict');
    expect(warning).toHaveTextContent('Изменили вы оба: Цена.');
    expect(screen.getByTestId('price-input')).toHaveValue('31000');
    expect(patches(api)).toHaveLength(1);

    fireEvent.click(screen.getByTestId('save-button'));
    expect(await screen.findByText('Товар сохранён.')).toBeInTheDocument();
    expect(patches(api)[1]).toEqual({ price_uzs: 31000, expected_updated_at: NEWER });
    expect(screen.queryByTestId('product-conflict')).not.toBeInTheDocument();
  });
});

describe('ProductFormView: weight', () => {
  it('offers a step that is not in the usual list and refuses more than a tonne at once', async () => {
    installFakeApi(
      sessionHandler('admin'),
      categories,
      getProduct(product({ weight_step_g: 300, stock_quantity: 1500 })),
    );
    renderAdmin(<ProductFormView id={IDS.product} />);
    expect(await screen.findByTestId('product-weight-step')).toHaveTextContent('300');

    chooseOption('product-weight-step', '');
    type('stock-input', '1500');
    chooseOption('product-weight-step', '100');
    expect(screen.getByTestId('stock-input')).toHaveValue('1500000');
    expect(screen.getByText('Не больше 1 000 000 г (1000 кг).')).toBeInTheDocument();
  });

  it('shows a refused step next to its field', async () => {
    installFakeApi(
      sessionHandler('admin'),
      categories,
      getProduct(product({ weight_step_g: 100 })),
      (call) =>
        call.method === 'PATCH'
          ? apiError(422, 'validation_error', {
              details: [{ loc: ['body', 'weight_step_g'], msg: 'x' }],
            })
          : undefined,
    );
    renderAdmin(<ProductFormView id={IDS.product} />);
    await screen.findByTestId('product-weight-step');
    chooseOption('product-weight-step', '500');
    fireEvent.click(screen.getByTestId('save-button'));
    expect(await screen.findByText('Выберите шаг из списка.')).toBeInTheDocument();
    expect(screen.getByTestId('product-weight-step')).toHaveAttribute('aria-invalid', 'true');
    chooseOption('product-weight-step', '250');
    expect(screen.queryByText('Выберите шаг из списка.')).not.toBeInTheDocument();
  });
});

describe('ProductFormView: leaving with unsaved changes', () => {
  const unload = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it('asks before a link or a reload drops them, and not when there are none', async () => {
    const push = vi.spyOn(useRouter(), 'push');
    installFakeApi(sessionHandler('admin'), categories, getProduct());
    renderAdmin(<ProductFormView id={IDS.product} />);
    await screen.findByTestId('price-input');
    expect(unload()).toBe(false);

    type('price-input', '31000');
    expect(unload()).toBe(true);
    const back = screen.getByTestId('product-back');
    fireEvent.click(back);
    expect(push).not.toHaveBeenCalled();
    expect(await screen.findByRole('dialog', { name: 'Изменения не сохранены' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Отмена' }));
    expect(screen.getByTestId('price-input')).toHaveValue('31000');

    fireEvent.click(back);
    fireEvent.click(await screen.findByTestId('confirm-action'));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/ru/catalog/products'));
    expect(unload()).toBe(false);
    push.mockRestore();
  });

  it('asks on the browser Back button where the browser lets a page do so', async () => {
    const navigation = Object.assign(new EventTarget(), { traverseTo: vi.fn() });
    vi.stubGlobal('navigation', navigation);
    installFakeApi(sessionHandler('admin'), categories, getProduct());
    renderAdmin(<ProductFormView id={IDS.product} />);
    await screen.findByTestId('price-input');
    const goBack = () => {
      const event = Object.assign(new Event('navigate', { cancelable: true }), {
        navigationType: 'traverse',
        destination: { key: 'previous' },
      });
      act(() => void navigation.dispatchEvent(event));
      return event.defaultPrevented;
    };
    expect(goBack()).toBe(false);
    type('price-input', '31000');
    expect(goBack()).toBe(true);
    fireEvent.click(await screen.findByTestId('confirm-action'));
    await waitFor(() => expect(navigation.traverseTo).toHaveBeenCalledWith('previous'));
    expect(goBack()).toBe(false);
  });
});

describe('ProductFormView: image preview', () => {
  it('previews a photo of the image host from its own address', async () => {
    const photo = 'https://img.muniramarket.uz/products/m-0a-b.webp';
    installFakeApi(sessionHandler('admin'), categories, getProduct(product({ image_url: photo })));
    renderAdmin(<ProductFormView id={IDS.product} />);
    expect(await screen.findByRole('img', { name: 'Изображение товара' })).toHaveAttribute(
      'src',
      photo,
    );
    expect(screen.queryByTestId('image-preview-note')).not.toBeInTheDocument();
  });

  it('never loads an image of another host (the CSP blocks it): placeholder plus a note', async () => {
    const api = installFakeApi(sessionHandler('admin'), categories, getProduct(), (call) =>
      call.method === 'PATCH'
        ? json(product({ image_url: 'https://cdn.example.com/apple.jpg' }))
        : undefined,
    );
    const { container } = renderAdmin(<ProductFormView id={IDS.product} />);
    await screen.findByTestId('product-image-url');

    type('product-image-url', 'https://cdn.example.com/apple.jpg');
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('img', { name: 'Изображение товара' })).toHaveAttribute(
      'data-testid',
      'photo-placeholder',
    );
    expect(screen.getByTestId('image-preview-note')).toHaveTextContent(
      'Здесь видны только собственные фото магазина',
    );
    // The field still validates and saves as before.
    expect(screen.getByTestId('product-image-url')).toHaveAttribute('aria-invalid', 'false');
    fireEvent.click(screen.getByTestId('save-button'));
    await waitFor(() => expect(api.calls.some((call) => call.method === 'PATCH')).toBe(true));
    expect(api.calls.find((call) => call.method === 'PATCH')?.body).toEqual({
      image_url: 'https://cdn.example.com/apple.jpg',
      expected_updated_at: STAMP,
    });
  });

  it('shows the placeholder without a note when there is no address', async () => {
    installFakeApi(sessionHandler('admin'), categories, getProduct());
    const { container } = renderAdmin(<ProductFormView id={IDS.product} />);
    await screen.findByTestId('product-image-url');
    expect(container.querySelector('img')).toBeNull();
    expect(screen.queryByTestId('image-preview-note')).not.toBeInTheDocument();
  });
});

describe('ProductFormView: create', () => {
  it('suggests the slug from the SKU until the admin edits it, and posts the full body', async () => {
    setLocation('/ru/catalog/products/new');
    const api = installFakeApi(sessionHandler('admin'), categories, (call) =>
      call.method === 'POST' && call.path === '/api/v1/admin/products'
        ? json(product(), { status: 201 })
        : undefined,
    );
    renderAdmin(<ProductFormView />);
    await screen.findByTestId('product-sku');

    type('product-sku', 'MILK_1.5L');
    expect(screen.getByTestId('product-slug')).toHaveValue('milk-1-5l');
    type('product-slug', 'my-milk');
    type('product-sku', 'MILK-2L');
    expect(screen.getByTestId('product-slug')).toHaveValue('my-milk');

    type('product-name-uz', 'Sut');
    type('product-name-ru', 'Молоко');
    type('product-name-en', 'Milk');
    chooseOption('product-category', IDS.subcategory);
    type('price-input', '12500');
    fireEvent.click(screen.getByTestId('save-button'));

    await waitFor(() => expect(api.calls.some((call) => call.method === 'POST')).toBe(true));
    const post = api.calls.find((call) => call.method === 'POST');
    expect(post?.body).toMatchObject({
      sku: 'MILK-2L',
      slug: 'my-milk',
      name_uz: 'Sut',
      name_ru: 'Молоко',
      name_en: 'Milk',
      category_id: IDS.subcategory,
      unit: 'piece',
      price_uzs: 12500,
      old_price_uzs: null,
      stock_quantity: null,
      is_active: true,
      image_url: null,
    });
  });
});
