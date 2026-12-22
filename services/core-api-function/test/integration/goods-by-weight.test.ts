/** Goods sold by weight over HTTP (ADR 0020): grams in the cart, the order, the stock and the POS. */
import { readFile } from 'node:fs/promises';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Database } from '../../src/db.ts';
import {
  call,
  createTestApp,
  hasDatabase,
  resetDatabase,
  testDatabase,
} from '../helpers/harness.ts';
import { createStaff, type TestSession } from '../helpers/fixtures.ts';
import {
  addCategory,
  addProduct,
  addToCart,
  as,
  connectStaffChat,
  customer,
  errorOf,
  place,
  placeOrder,
  stockOf,
  type Customer,
} from './catalog.seed.ts';

type Json = Record<string, unknown>;
interface Lines {
  items: Json[];
  item_count: number;
  total_uzs: number;
}

describe.skipIf(!hasDatabase)('goods sold by weight', () => {
  const db = testDatabase() as Database;
  const app = createTestApp({ db });
  let me: Customer;
  let admin: { user: { id: string }; session: TestSession };
  let category: string;
  let potatoes: string;

  const staff = (method: string, path: string, json?: Json) =>
    call(app, method, `/api/v1/admin/${path}`, {
      entrance: 'admin',
      cookie: admin.session.cookie,
      headers: admin.session.writeHeaders,
      ...(json === undefined ? {} : { json }),
    });
  const add = (productId: string, quantity: number) =>
    as(app, me).post('/api/v1/cart/items', { product_id: productId, quantity });
  const cart = async () => (await (await as(app, me).get('/api/v1/cart')).json()) as Lines;
  const product = async (id: string) =>
    (await db.query('SELECT * FROM products WHERE id = $1', [id])).rows[0] as Json;

  beforeEach(async () => {
    await resetDatabase(db);
    me = await customer(db);
    admin = await createStaff(db, 'admin');
    category = await addCategory(db, 'sabzavot');
    potatoes = await addProduct(db, category, 'kartoshka', {
      price: 6_900,
      stock: 10_430,
      unit: 'kg',
      weightStepG: 500,
    });
  });

  it('lists what can be sold in whole steps', async () => {
    const listed = (await (await as(app, me).get('/api/v1/products/kartoshka')).json()) as Json;
    expect(listed).toMatchObject({
      unit: 'kg',
      weight_step_g: 500,
      price_uzs: 6_900,
      stock_quantity: 10_000,
      in_stock: true,
      low_stock: false,
    });
    await db.query('UPDATE products SET stock_quantity = 480 WHERE id = $1', [potatoes]);
    const left = (await (await as(app, me).get('/api/v1/products?in_stock=true')).json()) as Lines;
    expect(left.items).toEqual([]); // less than one step cannot be sold
  });

  it('prices grams per kg, counts the line as one item and refuses broken steps', async () => {
    const milk = await addProduct(db, category, 'sut', { price: 12_000, stock: 5 });
    await addToCart(app, me, milk, 2);
    await addToCart(app, me, potatoes, 1_500);
    expect(await cart()).toMatchObject({ item_count: 3, total_uzs: 24_000 + 10_350 });

    await errorOf(await add(potatoes, 1), 422, 'validation_error');
    await errorOf(await add(potatoes, 750), 422, 'validation_error');
    await errorOf(await add(milk, 500), 422, 'validation_error'); // pieces stay capped at 99
    const refused = await errorOf(await add(potatoes, 9_000), 409, 'insufficient_stock');
    expect(refused['available_quantity']).toBe(10_000);

    await db.query('UPDATE products SET stock_quantity = 90000 WHERE id = $1', [potatoes]);
    await errorOf(await add(potatoes, 49_000), 422, 'validation_error'); // 50.5 kg in one line
  });

  it('orders, shortens and cancels in grams', async () => {
    await connectStaffChat(db, -100_900);
    await addToCart(app, me, potatoes, 1_500);
    const order = await place(app, me);
    expect(await stockOf(db, potatoes)).toBe(8_930);
    const line = (await (await as(app, me).get(`/api/v1/orders/${order.id}`)).json()) as Lines;
    expect(line).toMatchObject({ item_count: 1, total_uzs: 10_350 });
    expect(line.items[0]).toMatchObject({
      unit: 'kg',
      weighed: true,
      unit_price_uzs: 6_900,
      quantity: 1_500,
      line_total_uzs: 10_350,
    });

    // The scales said 1.234 kg: any gram up to what was ordered.
    const lowered = await staff('PATCH', `orders/${order.id}/items/${potatoes}`, {
      quantity: 1_234,
      reason: 'Tarozida kam chiqdi',
    });
    expect(lowered.status).toBe(200);
    expect(await lowered.json()).toMatchObject({
      item_count: 1,
      total_uzs: 8_515,
      items: [{ weighed: true, quantity: 1_234, original_quantity: 1_500, line_total_uzs: 8_515 }],
      adjustments: [{ weighed: true, from_quantity: 1_500, to_quantity: 1_234 }],
    });
    expect(await stockOf(db, potatoes)).toBe(8_930 + 266);

    const { rows } = await db.query<{ payload: { changes?: Json[]; details?: { items: Json[] } } }>(
      'SELECT payload FROM notification_outbox ORDER BY created_at, id',
    );
    const messages = rows.map((row) => row.payload);
    expect(messages.find((m) => m.details)?.details?.items[0]).toMatchObject({
      quantity: 1_500,
      unit: 'g',
    });
    expect(messages.find((m) => m.changes)?.changes?.[0]).toMatchObject({ unit: 'g' });

    const cancelled = await as(app, me).post(`/api/v1/orders/${order.id}/cancel`, {
      reason: 'Fikrim o‘zgardi',
    });
    expect(cancelled.status).toBe(200);
    expect(await stockOf(db, potatoes)).toBe(10_430);
  });

  it('refuses an order whose shown total was computed for whole kilograms', async () => {
    await addToCart(app, me, potatoes, 1_500);
    await errorOf(await placeOrder(app, me, 6_900 * 1_500), 409, 'price_changed');
  });

  it('an admin switches a product to weight and back without changing the amounts', async () => {
    const rice = await addProduct(db, category, 'guruch', { price: 20_000, stock: 11, unit: 'kg' });
    await addToCart(app, me, rice, 2);
    const before = await place(app, me); // 2 kg, ordered while sold by the whole kilogram
    await addToCart(app, me, rice, 3);

    const on = await staff('PATCH', `products/${rice}`, { weight_step_g: 500 });
    expect(await on.json()).toMatchObject({
      weight_step_g: 500,
      stock_quantity: 9_000,
      sellable_quantity: 9_000,
    });
    expect((await cart()).items[0]).toMatchObject({ quantity: 3_000, line_total_uzs: 60_000 });

    // The old order still holds 2 whole kilograms: they come back as grams.
    await as(app, me).post(`/api/v1/orders/${before.id}/cancel`, { reason: 'Kerak emas' });
    expect(await stockOf(db, rice)).toBe(11_000);

    const off = await staff('PATCH', `products/${rice}`, { weight_step_g: null });
    expect(await off.json()).toMatchObject({ weight_step_g: null, stock_quantity: 11 });
    expect((await cart()).items[0]).toMatchObject({ quantity: 3, line_total_uzs: 60_000 });
  });

  it('only goods priced per kg can be sold by weight', async () => {
    const milk = await addProduct(db, category, 'sut', { price: 12_000, stock: 5 });
    const kept = await staff('PATCH', `products/${milk}`, {
      weight_step_g: 100,
      price_uzs: 12_500,
    });
    expect(await kept.json()).toMatchObject({ weight_step_g: null, stock_quantity: 5 });
    const piece = await staff('PATCH', `products/${potatoes}`, { unit: 'piece' });
    expect(await piece.json()).toMatchObject({
      unit: 'piece',
      weight_step_g: null,
      stock_quantity: 10,
    });
  });

  it('the one-off script converts every active product priced per kg, once', async () => {
    const nuts = await addProduct(db, category, 'yongoq', { price: 90_000, stock: 18, unit: 'kg' });
    const milk = await addProduct(db, category, 'sut', { price: 12_000, stock: 5 });
    await addToCart(app, me, nuts, 2);
    const script = await readFile(
      new URL('../../../../infra/neon/sql/30-goods-by-weight.sql', import.meta.url),
      'utf8',
    );
    for (let run = 0; run < 2; run += 1) {
      await db.tx(async (client) => {
        await client.query(script);
      });
    }
    expect(await product(nuts)).toMatchObject({ weight_step_g: 100, stock_quantity: 18_000 });
    expect(await product(milk)).toMatchObject({ weight_step_g: null, stock_quantity: 5 });
    expect(await product(potatoes)).toMatchObject({ weight_step_g: 500, stock_quantity: 10_430 });
    expect(await cart()).toMatchObject({ item_count: 1, total_uzs: 180_000 });
  });
});
