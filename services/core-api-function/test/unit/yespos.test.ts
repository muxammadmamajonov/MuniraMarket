import { describe, expect, it } from 'vitest';
import {
  createYesposClient,
  retryAfterFrom,
  validateYesposOrder,
  YesposError,
  type YesposOrder,
} from '../../src/integrations/yespos/client.ts';
import {
  DEFAULT_YESPOS_BASE_URL,
  readYesposConfig,
  YesposConfigError,
  type YesposConfig,
} from '../../src/integrations/yespos/config.ts';

// Test-only key; not a real credential.
const KEY = 'test-only-yespos-key-0123456789';
const CONFIG: YesposConfig = {
  apiKey: KEY,
  baseUrl: DEFAULT_YESPOS_BASE_URL,
  branchId: 7,
  appName: 'MuniraMarket',
};

interface Seen {
  url: string;
  headers: Headers;
  body: unknown;
}

function fakeFetch(answer: (seen: Seen) => Response | Promise<Response>) {
  const calls: Seen[] = [];
  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const seen: Seen = {
      url: String(input),
      headers: new Headers(init?.headers),
      body: JSON.parse(String(init?.body ?? 'null')),
    };
    calls.push(seen);
    return answer(seen);
  };
  return { calls, fetch };
}

const okJson = (data: unknown, extra: Record<string, unknown> = {}) =>
  Response.json({ code: 0, message: 'OK', data, ...extra });

const order = (extra: Partial<YesposOrder> = {}): YesposOrder => ({
  type: 1,
  items: [{ item: 2, qty: 2, price: 15000 }],
  payments: [{ payment_id: 1, value: 30000 }],
  ...extra,
});

describe('readYesposConfig', () => {
  it('is off without a key and applies the defaults with one', () => {
    expect(readYesposConfig({})).toBeNull();
    expect(readYesposConfig({ YESPOS_API_KEY: '  ' })).toBeNull();
    expect(readYesposConfig({ YESPOS_API_KEY: KEY })).toEqual({
      apiKey: KEY,
      baseUrl: 'https://marketplace.yestask.uz/api/v1',
      branchId: null,
      appName: 'MuniraMarket',
    });
  });

  it('normalises the base URL and reads branch and app name', () => {
    expect(
      readYesposConfig({
        YESPOS_API_KEY: KEY,
        YESPOS_API_BASE_URL: 'https://marketplace.yestask.uz/api/v1/',
        YESPOS_BRANCH_ID: '3',
        YESPOS_APP_NAME: 'YesPOS',
      }),
    ).toMatchObject({
      baseUrl: 'https://marketplace.yestask.uz/api/v1',
      branchId: 3,
      appName: 'YesPOS',
    });
  });

  it.each([
    [{ YESPOS_API_BASE_URL: 'http://marketplace.yestask.uz/api/v1' }, 'https'],
    [{ YESPOS_API_BASE_URL: 'not a url' }, 'valid URL'],
    [{ YESPOS_API_BASE_URL: 'https://x.uz/api?x=1' }, 'plain origin'],
    [{ YESPOS_BRANCH_ID: '0' }, 'positive integer'],
    [{ YESPOS_BRANCH_ID: 'abc' }, 'positive integer'],
    [{ YESPOS_APP_NAME: '<script>' }, 'YESPOS_APP_NAME'],
  ])('rejects %j without echoing values', (extra, message) => {
    let caught: unknown;
    try {
      readYesposConfig({ YESPOS_API_KEY: KEY, ...extra });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(YesposConfigError);
    expect(String(caught)).toContain(message);
    expect(String(caught)).not.toContain(KEY);
  });
});

describe('validateYesposOrder', () => {
  it('accepts the documented example and float-noise totals', () => {
    expect(() => validateYesposOrder(order())).not.toThrow();
    expect(() =>
      validateYesposOrder(
        order({
          items: [{ item: 5, qty: 0.3, price: 10000 }],
          payments: [{ payment_id: 1, value: 3000 }],
        }),
      ),
    ).not.toThrow();
  });

  it.each([
    [{ items: [] }, 'items must not be empty'],
    [{ payments: [] }, 'payments must not be empty'],
    [{ payments: [{ payment_id: 1, value: 29999 }] }, 'sum of items must equal sum of payments'],
    [{ items: [{ item: 0, qty: 1, price: 30000 }] }, 'positive integer'],
    [{ items: [{ item: 2, qty: 0, price: 30000 }] }, 'qty'],
    [{ payments: [{ payment_id: 1.5, value: 30000 }] }, 'payment_id'],
  ])('rejects %j', (extra, message) => {
    expect(() => validateYesposOrder(order(extra as Partial<YesposOrder>))).toThrow(message);
  });
});

describe('retryAfterFrom', () => {
  it('reads the documented "Qolgan vaqt" suffix', () => {
    expect(
      retryAfterFrom('Har 1 daqiqada faqat 15 ta so‘rov yuborish mumkin. Qolgan vaqt: 19s'),
    ).toBe(19);
    expect(retryAfterFrom('something else')).toBeNull();
  });
});

describe('createYesposClient', () => {
  it('lists branches with the API-Key header and an empty JSON body', async () => {
    const { calls, fetch } = fakeFetch(() =>
      okJson([{ id: 1, name: 'Munira 1-filial', comment: '', address: '', phone: '' }]),
    );
    const branches = await createYesposClient({ config: CONFIG, fetch }).listBranches();
    expect(branches).toEqual([
      { id: 1, name: 'Munira 1-filial', comment: '', address: '', phone: '' },
    ]);
    expect(calls[0]?.url).toBe('https://marketplace.yestask.uz/api/v1/branch/list');
    expect(calls[0]?.headers.get('API-Key')).toBe(KEY);
    expect(calls[0]?.body).toEqual({});
  });

  it('reads the catalogue, optionally filtered by product ids', async () => {
    const category = {
      id: 66,
      parent: 0,
      name: 'Напитки',
      image: '',
      description: '',
      products: [
        {
          id: 549,
          category: 66,
          name: 'Coca-cola 0.5L',
          sku: '10523',
          image: '',
          description: '',
          classcode: '02106999999000000',
          package_code: 1514409,
        },
      ],
    };
    const { calls, fetch } = fakeFetch(() => okJson([category]));
    const client = createYesposClient({ config: CONFIG, fetch });
    expect(await client.listCatalog()).toEqual({
      categories: 1,
      products: [{ id: 549, name: 'Coca-cola 0.5L', sku: '10523', classcode: '02106999999000000' }],
      unreadable: { count: 0, ids: [] },
    });
    await client.listCatalog([549]);
    expect(calls.map((c) => c.body)).toEqual([{}, { product_ids: [549] }]);
  });

  it('skips and counts the records it cannot read, naming those with an id', async () => {
    const { fetch } = fakeFetch((seen) =>
      seen.url.includes('/info')
        ? okJson([{ product_id: 1, price: 1000, stock: 2 }, { product_id: 2, price: null }, 'x'])
        : okJson([
            { products: [{ id: 1, name: 'Non' }, { id: 2, name: null }, { name: 'Suv' }] },
            { products: null },
            { products: 'x' },
          ]),
    );
    const client = createYesposClient({ config: CONFIG, fetch });
    expect(await client.listCatalog()).toEqual({
      categories: 3,
      products: [{ id: 1, name: 'Non' }],
      unreadable: { count: 3, ids: [2] },
    });
    expect(await client.productsInfo()).toEqual({
      items: [{ product_id: 1, price: 1000, stock: 2 }],
      pagination: null,
      unreadable: { count: 2, ids: [2] },
    });
  });

  it('sends the Branch header and page/limit for products info', async () => {
    const { calls, fetch } = fakeFetch(() =>
      okJson([{ product_id: 101, price: 25000, stock: 12, low_stock: 3 }], {
        pagination: { page: 2, limit: 100, total_items: 150, total_pages: 2 },
      }),
    );
    const result = await createYesposClient({ config: CONFIG, fetch }).productsInfo({ page: 2 });
    expect(result.items[0]?.price).toBe(25000);
    expect(result.pagination?.total_pages).toBe(2);
    expect(calls[0]?.url).toBe(
      'https://marketplace.yestask.uz/api/v1/marketplace/products/info?page=2&limit=100',
    );
    expect(calls[0]?.headers.get('Branch')).toBe('7');
  });

  it('uses the only branch when YESPOS_BRANCH_ID is unset, looked up once', async () => {
    const { calls, fetch } = fakeFetch((seen) =>
      seen.url.endsWith('/branch/list')
        ? okJson([{ id: 4, name: 'Munira' }])
        : okJson([], { pagination: { page: 1, limit: 0, total_items: 0, total_pages: 0 } }),
    );
    const client = createYesposClient({ config: { ...CONFIG, branchId: null }, fetch });
    await client.productsInfo();
    await client.productsInfo();
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual([
      '/api/v1/branch/list',
      '/api/v1/marketplace/products/info',
      '/api/v1/marketplace/products/info',
    ]);
    expect(calls[1]?.headers.get('Branch')).toBe('4');
  });

  it('refuses to guess when there are several branches', async () => {
    const { fetch } = fakeFetch(() =>
      okJson([
        { id: 1, name: 'A' },
        { id: 2, name: 'B' },
      ]),
    );
    const client = createYesposClient({ config: { ...CONFIG, branchId: null }, fetch });
    await expect(client.productsInfo()).rejects.toMatchObject({ kind: 'branch_ambiguous' });
  });

  it('creates an order with AppName and an explicit null delivery_info', async () => {
    const { calls, fetch } = fakeFetch(() => okJson('Successfully created!'));
    await createYesposClient({ config: CONFIG, fetch }).createOrder(
      order({ note: '261031-7KQ2MX' }),
    );
    expect(calls[0]?.headers.get('AppName')).toBe('MuniraMarket');
    expect(calls[0]?.body).toEqual({
      type: 1,
      note: '261031-7KQ2MX',
      delivery_info: null,
      items: [{ item: 2, qty: 2, price: 15000 }],
      payments: [{ payment_id: 1, value: 30000 }],
    });
  });

  it('never sends an order that breaks the documented rules', async () => {
    const { calls, fetch } = fakeFetch(() => okJson('Successfully created!'));
    await expect(
      createYesposClient({ config: CONFIG, fetch }).createOrder(
        order({ payments: [{ payment_id: 1, value: 1 }] }),
      ),
    ).rejects.toThrow(TypeError);
    expect(calls).toHaveLength(0);
  });

  it.each([
    [401, { error: 'API-Key header topilmadi' }, 'unauthorized', null],
    [401, { error: 'Noto‘g‘ri API-Key' }, 'unauthorized', null],
    [
      429,
      { error: 'Har 1 daqiqada faqat 10 ta so‘rov yuborish mumkin. Qolgan vaqt: 49s' },
      'rate_limited',
      49,
    ],
    [
      200,
      { error: 'Har 1 sekundda faqat 1 ta so‘rov yuborish mumkin. Qolgan vaqt: 1s' },
      'rate_limited',
      1,
    ],
    [400, { error: 'Branch header topilmadi' }, 'branch_required', null],
    [400, { error: 'limit must be less than or equal to 500' }, 'rejected', null],
    [502, null, 'unavailable', null],
  ])('maps HTTP %i %j to %s', async (status, body, kind, retry) => {
    const { fetch } = fakeFetch(() =>
      body === null
        ? new Response('<html>502</html>', { status })
        : Response.json(body, { status }),
    );
    const caught = await createYesposClient({ config: CONFIG, fetch })
      .listBranches()
      .catch((error: unknown) => error);
    expect(caught).toBeInstanceOf(YesposError);
    expect(caught).toMatchObject({ kind, retryAfterSeconds: retry });
    // The upstream text (it can echo request data) and the key never reach the error.
    expect(String(caught)).not.toContain(KEY);
    if (body !== null) expect(String(caught)).not.toContain(body.error);
  });

  it('reports network failures, timeouts and unexpected shapes', async () => {
    const network = createYesposClient({
      config: CONFIG,
      fetch: () => Promise.reject(new TypeError('fetch failed')),
    });
    await expect(network.listBranches()).rejects.toMatchObject({ kind: 'network' });

    const slow = createYesposClient({
      config: CONFIG,
      timeoutMs: 5,
      fetch: (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    });
    await expect(slow.listBranches()).rejects.toMatchObject({ kind: 'timeout' });

    const slowBody = createYesposClient({
      config: CONFIG,
      fetch: () =>
        Promise.resolve(
          new Response(
            new ReadableStream({
              start: (controller) =>
                controller.error(new DOMException('timed out', 'TimeoutError')),
            }),
          ),
        ),
    });
    await expect(slowBody.listBranches()).rejects.toMatchObject({ kind: 'timeout' });

    const { fetch } = fakeFetch(() => okJson([{ id: 'one' }]));
    await expect(
      createYesposClient({ config: CONFIG, fetch }).listBranches(),
    ).rejects.toMatchObject({
      kind: 'invalid_response',
    });
  });
});
