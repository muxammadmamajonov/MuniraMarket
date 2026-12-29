import type { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AppBindings, Entrance } from '../../src/http/context.ts';
import { adjustItem, changeStatus } from '../../src/repositories/orders.ts';
import {
  call,
  createTestApp,
  hasDatabase,
  resetDatabase,
  testDatabase,
} from '../helpers/harness.ts';
import { signedHeaders } from '../unit/security/helpers.ts';

const SYNC = '/api/v1/internal/scheduler/yespos/sync';
const YESPOS = {
  apiKey: 'test-only-yespos-key',
  baseUrl: 'https://yespos.test/api/v1',
  branchId: 1,
  appName: 'MuniraMarket',
};

interface Item {
  id: number;
  name: string;
  sku?: string | null;
  classcode?: string | null;
  price: number;
  stock: number;
}

describe.skipIf(!hasDatabase)('POST /internal/scheduler/yespos/sync', () => {
  const db = testDatabase()!;
  let items: Item[];
  let upstreamStatus: number;
  /** Answers given before the normal ones, one per request, to the price list only. */
  let infoFailures: Array<() => Response>;
  let infoRequests: number;
  /** Raw records sent next to `items`, and what the price list says about its own size. */
  let extraProducts: unknown[];
  let extraCategories: unknown[];
  let extraInfo: unknown[];
  let pagination: Record<string, number> | undefined;
  let app: Hono<AppBindings>;

  const fetchYespos = async (input: string | URL | Request): Promise<Response> => {
    const url = String(input);
    if (upstreamStatus !== 200) return new Response('secret upstream text', { status: 503 });
    if (url.endsWith('/marketplace/products')) {
      const products = items.map(({ id, name, sku, classcode }) => ({
        id,
        category: 1,
        name,
        sku: sku === undefined ? String(id) : sku,
        classcode,
      }));
      return Response.json({
        code: 0,
        data: [
          { id: 1, parent: 0, name: 'Root', products: [...products, ...extraProducts] },
          ...extraCategories,
        ],
      });
    }
    if (url.endsWith('/marketplace/products/info')) {
      infoRequests += 1;
      const failure = infoFailures.shift();
      if (failure !== undefined) return failure();
      const data = items.map(({ id, price, stock }) => ({
        product_id: id,
        price,
        stock,
        low_stock: 0,
      }));
      return Response.json({ code: 0, data: [...data, ...extraInfo], pagination });
    }
    throw new Error(`unexpected ${url}`);
  };

  beforeEach(async () => {
    await resetDatabase(db);
    upstreamStatus = 200;
    infoFailures = [];
    infoRequests = 0;
    extraProducts = [];
    extraCategories = [];
    extraInfo = [];
    pagination = undefined;
    items = [
      { id: 1, name: ' COCA-COLA  Zero 0.5 л ', price: 9000, stock: 12 },
      { id: 2, name: 'SHAKAR KG', price: 14000, stock: 30.7 },
    ];
    app = createTestApp({ fetch: fetchYespos, yespos: YESPOS });
  });

  function post(options: { target?: Hono<AppBindings>; entrance?: Entrance; sign?: boolean } = {}) {
    const headers =
      options.sign === false
        ? {}
        : signedHeaders({
            method: 'POST',
            path: SYNC,
            keyId: 'scheduler',
            timestamp: Math.floor(Date.now() / 1000),
          });
    return call(options.target ?? app, 'POST', SYNC, {
      headers,
      entrance: options.entrance ?? 'scheduler',
    });
  }

  async function sync(): Promise<unknown> {
    const response = await post();
    expect(response.status).toBe(200);
    return response.json();
  }

  async function product(yesposId: number) {
    const { rows } = await db.query(
      `SELECT p.*, c.slug AS category FROM products p JOIN categories c ON c.id = p.category_id
        WHERE p.yespos_id = $1`,
      [yesposId],
    );
    return rows[0];
  }

  /** An order holding `quantity` units of the product; the units left the stock when placed. */
  async function order(yesposId: number, quantity: number, status: string): Promise<string> {
    const { rows } = await db.query<{ id: string }>(
      `WITH u AS (
         INSERT INTO users (telegram_user_id, first_name)
         VALUES ((random() * 1e9)::bigint, 'T') RETURNING id
       ), o AS (
         INSERT INTO orders (number, user_id, status, subtotal_uzs, total_uzs, item_count,
                             payment_method, recipient_name, recipient_phone, address_snapshot,
                             idempotency_key, idempotency_request_hash, cancel_reason)
         SELECT left(gen_random_uuid()::text, 8), u.id, $3::order_status, 0, 0, $2::int,
                'cash_on_delivery', 'T', '+998001234567', '{}'::jsonb, gen_random_uuid()::text,
                repeat('0', 64), CASE WHEN $3 = 'CANCELLED' THEN 'x' END
           FROM u RETURNING id
       )
       INSERT INTO order_items (order_id, product_id, sku, name_uz, name_ru, unit,
                                unit_price_uzs, quantity, line_total_uzs, stock_decremented)
       SELECT o.id, p.id, p.sku, p.name_uz, p.name_ru, p.unit, 0, $2::int, 0, true
         FROM o, products p WHERE p.yespos_id = $1
       RETURNING order_id::text AS id`,
      [yesposId, quantity, status],
    );
    return rows[0]!.id;
  }

  const ADMIN = { userId: null, role: 'admin' } as const;
  /** The product `shorten` lowers, set by the test. */
  const PRODUCT_ID = { value: '' };
  const cancel = (orderId: string) =>
    changeStatus(db, orderId, 'CANCELLED', { actor: ADMIN, reason: 'x', expectedStatus: null });
  const shorten = (orderId: string, quantity: number) =>
    adjustItem(db, orderId, PRODUCT_ID.value, {
      quantity,
      reason: 'x',
      markOutOfStock: false,
      actor: ADMIN,
    });

  it('creates visible products with a category, then changes nothing on the next run', async () => {
    expect(await sync()).toEqual({
      status: 'ok',
      upstream: 2,
      created: 2,
      updated: 0,
      unchanged: 0,
      hidden: 0,
      skipped: 0,
    });
    expect(await product(1)).toMatchObject({
      sku: '1',
      slug: 'coca-cola-zero-0-5-l-yp1',
      name_uz: 'Coca-Cola Zero 0,5 l',
      name_ru: 'Coca-Cola Zero 0,5 л',
      image_url: null,
      unit: 'piece',
      price_uzs: 9000,
      stock_quantity: 12,
      is_active: true,
    });
    // No `demo-*` category in an empty database: the product still gets a home.
    expect(await product(2)).toMatchObject({
      name_uz: 'Shakar',
      unit: 'kg',
      stock_quantity: 30_700,
      weight_step_g: 500,
      category: 'boshqa',
    });
    const { rows: categories } = await db.query(
      `SELECT name_en, image_url FROM categories WHERE slug = 'gazaklar'`,
    );
    expect(categories).toEqual([
      {
        name_en: 'Snacks and nuts',
        image_url: 'https://img.muniramarket.uz/categories/gazaklar-m1.webp',
      },
    ]);

    const listed = await call(app, 'GET', '/api/v1/products');
    expect(((await listed.json()) as { total: number }).total).toBe(2);

    expect(await sync()).toEqual({
      status: 'ok',
      upstream: 2,
      created: 0,
      updated: 0,
      unchanged: 2,
      hidden: 0,
      skipped: 0,
    });
    const audit = await db.query(
      `SELECT action, entity_id, actor_user_id, details FROM audit_log
        WHERE action <> 'category.create'`,
    );
    expect(audit.rows).toEqual([
      {
        action: 'catalog.import',
        entity_id: 'yespos',
        actor_user_id: null,
        details: { source: 'yespos', rows: 2, creates: 2, updates: 0, unchanged: 0 },
      },
    ]);
  });

  it('skips products that cannot be sold online', async () => {
    items = [
      { id: 1, name: 'Suv 1 l', price: 3000, stock: 5 },
      { id: 2, name: 'Narxsiz', price: 0, stock: 5 },
      { id: 3, name: 'Tugagan', price: 3000, stock: -4 },
      { id: 4, name: '4780040110261', price: 3000, stock: 5 },
      { id: 5, name: 'Pivo', price: 3000, stock: 5, classcode: '02203001001000000' },
    ];
    expect(await sync()).toMatchObject({ created: 1 });
    // Back in stock: created then.
    items[2]!.stock = 2;
    expect(await sync()).toMatchObject({ created: 1, unchanged: 1 });
  });

  it('updates only price and stock, keeping what an admin edited', async () => {
    await sync();
    await db.query(
      `UPDATE products SET name_uz = 'Admin nomi', is_active = false, old_price_uzs = 9500,
              image_url = 'https://cdn.test/a.webp', safety_stock = 2 WHERE yespos_id = 1`,
    );
    items[0] = { id: 1, name: 'Yangi nom', price: 10000, stock: 7.9 };
    expect(await sync()).toMatchObject({ created: 0, updated: 1, unchanged: 1 });
    expect(await product(1)).toMatchObject({
      name_uz: 'Admin nomi',
      is_active: false,
      image_url: 'https://cdn.test/a.webp',
      safety_stock: 2,
      price_uzs: 10000,
      // 9500 is no longer a discount.
      old_price_uzs: null,
      stock_quantity: 7,
    });
  });

  it('keeps the units of open orders reserved', async () => {
    await sync();
    await order(1, 3, 'NEW');
    await order(1, 2, 'OUT_FOR_DELIVERY');
    await order(1, 4, 'DELIVERED');
    await order(1, 4, 'CANCELLED');
    await sync();
    expect(await product(1)).toMatchObject({ stock_quantity: 7 });
    items[0]!.stock = 1;
    await sync();
    expect(await product(1)).toMatchObject({ stock_quantity: 0 });
  });

  it('gives back no more than YesPOS has when an order is cancelled or shortened', async () => {
    await sync();
    PRODUCT_ID.value = (await product(1))!.id as string;
    const first = await order(1, 3, 'NEW');
    const second = await order(1, 4, 'CONFIRMED');
    items[0]!.stock = 5; // sold in the shop meanwhile: 5 left, the orders hold 7
    await sync();
    expect(await product(1)).toMatchObject({ stock_quantity: 0, yespos_stock: 5 });

    await shorten(second, 1); // the order now holds 1 of its 4: 5 - 3 - 1 = 1 is free
    expect(await product(1)).toMatchObject({ stock_quantity: 1 });
    await cancel(first); // 5 - 1 = 4, not 1 + 3 + 3
    expect(await product(1)).toMatchObject({ stock_quantity: 4 });

    items[0]!.price = 0; // unpriced in YesPOS: nothing is sellable, whatever is cancelled
    await sync();
    await cancel(second);
    expect(await product(1)).toMatchObject({ stock_quantity: 0, yespos_stock: 0 });
  });

  it('gives back every unit of a product the sync does not manage', async () => {
    await sync();
    PRODUCT_ID.value = (await product(1))!.id as string;
    const id = await order(1, 3, 'NEW');
    await db.query('UPDATE products SET yespos_stock = NULL, stock_quantity = 0');
    await cancel(id);
    expect(await product(1)).toMatchObject({ stock_quantity: 3 });
  });

  describe('out-of-stock hold', () => {
    const markOut = (orderId: string) =>
      adjustItem(db, orderId, PRODUCT_ID.value, {
        quantity: 0,
        reason: 'x',
        markOutOfStock: true,
        actor: ADMIN,
      });

    beforeEach(async () => {
      await sync();
      PRODUCT_ID.value = (await product(1))!.id as string;
      const id = await order(1, 3, 'NEW');
      await sync();
      await markOut(id);
    });

    it('keeps a product staff marked out of stock at 0 on the next runs', async () => {
      expect(await product(1)).toMatchObject({ stock_quantity: 0, out_of_stock_hold: 12 });
      expect(await sync()).toMatchObject({ updated: 0 });
      expect(await product(1)).toMatchObject({ stock_quantity: 0, out_of_stock_hold: 12 });
    });

    it('ringing up sold units lowers the hold, and only a delivery releases it', async () => {
      items[0]!.stock = 9;
      await sync();
      expect(await product(1)).toMatchObject({
        stock_quantity: 0,
        out_of_stock_hold: 9,
        yespos_stock: 9,
      });
      items[0]!.stock = 10;
      await sync();
      expect(await product(1)).toMatchObject({ stock_quantity: 10, out_of_stock_hold: null });
      const { rows } = await db.query(
        `SELECT details FROM audit_log WHERE action = 'product.update'
          ORDER BY created_at DESC LIMIT 1`,
      );
      expect(rows[0]).toEqual({
        details: {
          changes: {
            stock_quantity: { from: 0, to: 10 },
            out_of_stock_hold: { from: 9, to: null },
          },
          source: 'yespos',
          sku: '1',
        },
      });
    });

    it('survives an answer without the product', async () => {
      items.push(...[3, 4, 5, 6].map((id) => ({ id, name: `Choy ${id}`, price: 5000, stock: 5 })));
      await sync();
      const [first] = items.splice(0, 1);
      await sync();
      expect(await product(1)).toMatchObject({ stock_quantity: 0, out_of_stock_hold: 12 });
      items.push(first!);
      await sync();
      expect(await product(1)).toMatchObject({ stock_quantity: 0, out_of_stock_hold: 12 });
    });

    it('is not lifted by a cancelled order', async () => {
      const other = await order(1, 2, 'NEW');
      await cancel(other);
      expect(await product(1)).toMatchObject({ stock_quantity: 0, out_of_stock_hold: 12 });
    });
  });

  it('writes who changed a price, and leaves updated_at to the admin panel', async () => {
    await sync();
    await db.query('UPDATE products SET old_price_uzs = 9500 WHERE yespos_id = 1');
    const before = await product(1);
    items[0] = { ...items[0]!, price: 10000, stock: 4 };
    items[1] = { ...items[1]!, stock: 20 };
    await sync();
    const after = await product(1);
    expect(after!['updated_at']).toEqual(before!['updated_at']);
    const { rows } = await db.query(
      `SELECT entity_id, actor_user_id, details FROM audit_log WHERE action = 'product.update'`,
    );
    // The stock moves all day: only the price is worth a row.
    expect(rows).toEqual([
      {
        entity_id: after!['id'],
        actor_user_id: null,
        details: {
          changes: {
            price_uzs: { from: 9000, to: 10000 },
            old_price_uzs: { from: 9500, to: null },
          },
          source: 'yespos',
          sku: '1',
        },
      },
    ]);
  });

  it('puts a new product on its shelf inside the aisle, or in the aisle when it is hidden', async () => {
    await db.query(
      `WITH aisle AS (
         INSERT INTO categories (slug, name_uz, name_ru)
         VALUES ('demo-ichimliklar', 'Ichimliklar', 'Напитки')
         RETURNING id
       )
       INSERT INTO categories (slug, name_uz, name_ru, parent_id, is_active)
       SELECT shelf, shelf, shelf, aisle.id, shelf <> 'suv'
         FROM aisle, unnest(ARRAY['gazli-ichimlik', 'suv']) AS shelf`,
    );
    items = [
      { id: 1, name: 'COCA-COLA 0.5 л', price: 9000, stock: 12 },
      { id: 2, name: 'Suv 1 l', price: 3000, stock: 5 },
    ];
    expect(await sync()).toMatchObject({ created: 2 });
    expect(await product(1)).toMatchObject({ category: 'gazli-ichimlik' });
    expect(await product(2)).toMatchObject({ category: 'demo-ichimliklar' });
    // Moved by an admin: the next run leaves it there.
    await db.query(
      `UPDATE products SET category_id = (SELECT id FROM categories WHERE slug = 'demo-ichimliklar')
        WHERE yespos_id = 1`,
    );
    await sync();
    expect(await product(1)).toMatchObject({ category: 'demo-ichimliklar' });
  });

  it('writes the categories it creates to the audit log', async () => {
    await sync();
    await sync();
    const { rows } = await db.query(
      `SELECT details->'changes'->'slug'->>'to' AS slug, details->>'source' AS source
         FROM audit_log WHERE action = 'category.create' ORDER BY slug`,
    );
    expect(rows).toEqual(
      ['bolalar', 'boshqa', 'gazaklar', 'konserva-souslar', 'uy-gigiyena'].map((slug) => ({
        slug,
        source: 'yespos',
      })),
    );
  });

  it('adds goods that look like alcohol or tobacco hidden', async () => {
    items = [
      { id: 1, name: 'Suv 1 l', price: 3000, stock: 5 },
      { id: 2, name: 'Пиво Сарбаст 0.5', price: 9000, stock: 5 },
      { id: 3, name: 'Winston blue', price: 20000, stock: 5 },
    ];
    expect(await sync()).toMatchObject({ created: 3, hidden: 2 });
    expect(await product(1)).toMatchObject({ is_active: true });
    expect(await product(2)).toMatchObject({ is_active: false });
    expect(await product(3)).toMatchObject({ is_active: false });
    // Shown by an admin: the next run does not hide it again.
    await db.query('UPDATE products SET is_active = true WHERE yespos_id = 2');
    await sync();
    expect(await product(2)).toMatchObject({ is_active: true });
  });

  it('gives a product a SKU of its own when the till has none that fits', async () => {
    items = [
      { id: 1, name: 'Suv bir', price: 3000, stock: 5, sku: '478/00 1' },
      { id: 2, name: 'Suv ikki', price: 3000, stock: 5, sku: '4780' },
      { id: 3, name: 'Suv uch', price: 3000, stock: 5, sku: '4780' },
      { id: 4, name: 'Suv tort', price: 3000, stock: 5, sku: null },
    ];
    expect(await sync()).toMatchObject({ created: 4, skipped: 0 });
    const skus = await Promise.all([1, 2, 3, 4].map(async (id) => (await product(id))!['sku']));
    expect(skus).toEqual(['YP-1', '4780', 'YP-3', 'YP-4']);
  });

  it('counts a product it could not add', async () => {
    await sync();
    await db.query(
      `INSERT INTO products (category_id, sku, slug, name_uz, name_ru, unit, price_uzs)
       SELECT id, v.sku, v.sku, 'Qo‘lda', 'Вручную', 'piece', 1000
         FROM (SELECT id FROM categories LIMIT 1) c, (VALUES ('77'), ('YP-77')) v(sku)`,
    );
    items.push({ id: 77, name: 'SKU band', price: 5000, stock: 5 });
    expect(await sync()).toMatchObject({ created: 0, skipped: 1 });
  });

  it('one unreadable record does not stop the rest, and its product stays as it was', async () => {
    items.push(...[3, 4, 5].map((id) => ({ id, name: `Choy ${id}`, price: 5000, stock: 5 })));
    await sync();
    const [coke] = items.splice(0, 1);
    extraProducts = [{ id: 1, name: coke!.name }, { id: 'x' }, null];
    extraInfo = [{ product_id: 1, price: 'free', stock: 3 }];
    items[0]!.price = 15000;
    expect(await sync()).toMatchObject({ status: 'ok', updated: 1 });
    expect(await product(1)).toMatchObject({ price_uzs: 9000, stock_quantity: 12 });
    expect(await product(2)).toMatchObject({ price_uzs: 15000 });
  });

  it('leaves the products of an unreadable category as they were', async () => {
    items.push(...[3, 4, 5, 6].map((id) => ({ id, name: `Choy ${id}`, price: 5000, stock: 5 })));
    await sync();
    items.splice(0, 1);
    extraCategories = [{ id: 2, parent: 0, name: 'Suv', products: 'x' }];
    extraInfo = [{ product_id: 1, price: 9500, stock: 3 }];
    expect(await sync()).toMatchObject({ status: 'ok', updated: 0 });
    expect(await product(1)).toMatchObject({ price_uzs: 9000, stock_quantity: 12 });
    // Once every category is readable, a product without one is sold out as before.
    extraCategories = [];
    expect(await sync()).toMatchObject({ status: 'ok', updated: 1 });
    expect(await product(1)).toMatchObject({ price_uzs: 9000, stock_quantity: 0 });
  });

  it('changes nothing when the price list says it is only a part', async () => {
    await sync();
    items[0]!.price = 1;
    pagination = { page: 1, limit: 2, total_items: 3, total_pages: 2 };
    expect(await sync()).toEqual({ status: 'incomplete_upstream', upstream: 2 });
    expect(await product(1)).toMatchObject({ price_uzs: 9000 });
    pagination = { page: 1, limit: 0, total_items: 2, total_pages: 1 };
    expect(await sync()).toMatchObject({ status: 'ok', updated: 1 });
  });

  it('sells out what YesPOS dropped or left without a price, keeping the last price', async () => {
    items.push({ id: 3, name: 'Choy', price: 5000, stock: 5 });
    const others = [4, 5].map((id) => ({ id, name: `Kofe ${id}`, price: 7000, stock: 5 }));
    items.push(...others);
    await sync();
    items = [items[0]!, { ...items[1]!, price: 0 }, ...others];
    expect(await sync()).toMatchObject({ updated: 2, unchanged: 3 });
    expect(await product(2)).toMatchObject({ price_uzs: 14000, stock_quantity: 0 });
    expect(await product(3)).toMatchObject({ price_uzs: 5000, stock_quantity: 0 });
  });

  it('changes nothing when the answer lost most of the catalogue', async () => {
    items = [1, 2, 3, 4, 5].map((id) => ({ id, name: `Choy ${id}`, price: 5000, stock: 5 }));
    await sync();
    items = items.slice(0, 3); // 60%: more than half, still not the catalogue
    expect(await sync()).toEqual({ status: 'incomplete_upstream', upstream: 3 });
    items = [];
    expect(await sync()).toEqual({ status: 'incomplete_upstream', upstream: 0 });
    expect(await product(5)).toMatchObject({ stock_quantity: 5 });
  });

  it('counts only linked products towards a complete answer', async () => {
    items = [1, 2, 3, 4, 5].map((id) => ({ id, name: `Choy ${id}`, price: 5000, stock: 5 }));
    await sync();
    const unrelated = Array.from({ length: 50 }, (_, i) => ({
      id: 100 + i,
      name: `Kofe ${i}`,
      price: 0,
      stock: 0,
    }));
    items = [...items.slice(0, 2), ...unrelated];
    expect(await sync()).toEqual({ status: 'incomplete_upstream', upstream: 52 });
    expect(await product(5)).toMatchObject({ stock_quantity: 5 });
  });

  it('leaves hand-made and archived products alone', async () => {
    await sync();
    await db.query(
      `UPDATE products SET is_active = false, archived_at = now() WHERE yespos_id = 1`,
    );
    await db.query(
      `INSERT INTO products (category_id, sku, slug, name_uz, name_ru, unit, price_uzs)
       SELECT id, '77', 'qolda', 'Qo‘lda', 'Вручную', 'piece', 1000 FROM categories LIMIT 1`,
    );
    items[0]!.price = 1;
    items.push({ id: 77, name: 'SKU band', price: 5000, stock: 5 });
    expect(await sync()).toMatchObject({ created: 1, updated: 0, skipped: 0 });
    expect(await product(1)).toMatchObject({ price_uzs: 9000 });
    // The till's SKU is taken: the new product gets one made from its YesPOS id.
    expect(await product(77)).toMatchObject({ sku: 'YP-77', price_uzs: 5000 });
    const manual = await db.query(`SELECT price_uzs, yespos_id FROM products WHERE sku = '77'`);
    expect(manual.rows).toEqual([{ price_uzs: 1000, yespos_id: null }]);
  });

  it('creates each product once when two runs overlap', async () => {
    const results = (await Promise.all([sync(), sync(), sync()])) as Array<{ status: string }>;
    expect(results.some((result) => result.status === 'ok')).toBe(true);
    expect((await db.query('SELECT id FROM products')).rows).toHaveLength(2);
  });

  it('answers 503 without the upstream text when YesPOS fails, changing nothing', async () => {
    await sync();
    upstreamStatus = 503;
    const response = await post();
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('secret upstream text');
    expect(await product(1)).toMatchObject({ stock_quantity: 12 });
  });

  it.each([
    [
      'a timeout',
      () => {
        throw new DOMException('timed out', 'TimeoutError');
      },
    ],
    [
      'a network error',
      () => {
        throw new TypeError('fetch failed');
      },
    ],
    ['a server error', () => new Response('x', { status: 502 })],
  ])('reads once more after %s', async (_name, failure) => {
    infoFailures = [failure];
    expect(await sync()).toMatchObject({ status: 'ok', created: 2 });
    expect(infoRequests).toBe(2);
  });

  it('gives up after the second failure, and at once when a retry cannot help', async () => {
    const down = () => new Response('x', { status: 502 });
    infoFailures = [down, down];
    expect((await post()).status).toBe(503);
    expect(infoRequests).toBe(2);

    infoFailures = [() => new Response('x', { status: 401 })];
    expect((await post()).status).toBe(503);
    expect(infoRequests).toBe(3);
  });

  it('is off without a key, and exists only for the signed scheduler entrance', async () => {
    const off = await post({ target: createTestApp({ fetch: fetchYespos }) });
    expect(await off.json()).toEqual({ status: 'disabled' });
    expect((await post({ entrance: 'public' })).status).toBe(404);
    expect((await post({ entrance: 'admin' })).status).toBe(404);
    expect((await post({ sign: false })).status).toBe(401);
  });
});
