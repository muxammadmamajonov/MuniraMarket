/** Admin edits of products YesPOS manages, the out-of-stock hold and lost-update checks. */
import { beforeEach, describe, expect, it } from 'vitest';
import { Database } from '../../src/db.ts';
import { createTestApp, hasDatabase, resetDatabase, testDatabase } from '../helpers/harness.ts';
import { adminCall, auditRows, errorOf, jsonOf, staff, type Actor } from './admin-helpers.ts';
import {
  addCategory,
  addProduct,
  addToCart,
  customer,
  place,
  type Customer,
  type ProductOptions,
} from './catalog.seed.ts';

describe.skipIf(!hasDatabase)('products YesPOS manages', () => {
  const db = testDatabase() as Database;
  const app = createTestApp({ db });
  let admin: Actor;
  let me: Customer;
  let category: string;

  beforeEach(async () => {
    await resetDatabase(db);
    admin = await staff(db, 'admin');
    me = await customer(db);
    category = await addCategory(db, 'mevalar');
  });

  const patch = (id: string, json: unknown) =>
    adminCall(app, admin, 'PATCH', `/api/v1/admin/products/${id}`, { json });
  const get = (id: string) => jsonOf(adminCall(app, admin, 'GET', `/api/v1/admin/products/${id}`));

  /** Linked to YesPOS, which reports the same stock (or `yesposStock`). */
  async function linked(options: ProductOptions & { yesposStock?: number; hold?: number } = {}) {
    const id = await addProduct(db, category, 'olma', { price: 12_000, stock: 5, ...options });
    await db.query(
      `UPDATE products SET yespos_id = 7, yespos_stock = COALESCE($2, stock_quantity),
              out_of_stock_hold = $3 WHERE id = $1`,
      [id, options.yesposStock ?? null, options.hold ?? null],
    );
    return id;
  }

  it('says who manages a product', async () => {
    expect(await get(await linked())).toMatchObject({
      managed_by_pos: true,
      out_of_stock_hold: false,
    });
    const own = await addProduct(db, category, 'nok');
    expect(await get(own)).toMatchObject({ managed_by_pos: false, out_of_stock_hold: false });
  });

  it('refuses a changed price or stock and accepts the current ones', async () => {
    const id = await linked();
    const refused = await patch(id, { price_uzs: 1, stock_quantity: 6, name_uz: 'Yangi' });
    expect(refused.status).toBe(409);
    expect(await errorOf(refused)).toMatchObject({
      code: 'managed_by_pos',
      details: [
        { loc: ['body', 'price_uzs'], msg: 'Managed by YesPOS' },
        { loc: ['body', 'stock_quantity'], msg: 'Managed by YesPOS' },
      ],
    });
    expect((await patch(id, { stock_quantity: null })).status).toBe(409);
    expect(await auditRows(db)).toEqual([]);

    const saved = await patch(id, { price_uzs: 12_000, stock_quantity: 5, name_uz: 'Yangi' });
    expect(saved.status).toBe(200);
    expect(await jsonOf(saved)).toMatchObject({ name_uz: 'Yangi', price_uzs: 12_000 });
    const [audit] = await auditRows(db);
    expect(Object.keys(audit?.details['changes'] as object)).toEqual(['name_uz']);
  });

  it('switches a product to weight with its stock in either measure', async () => {
    const id = await linked({ unit: 'kg', hold: 5, stock: 0, yesposStock: 5 });
    const on = await patch(id, { weight_step_g: 500, stock_quantity: 0 });
    expect(on.status, await on.clone().text()).toBe(200);
    const row = async () =>
      (await db.query('SELECT stock_quantity, yespos_stock, out_of_stock_hold FROM products'))
        .rows[0];
    // The till's 5 was "5 and something" kg: the hold covers up to the last gram of it.
    expect(await row()).toEqual({
      stock_quantity: 0,
      yespos_stock: 5_000,
      out_of_stock_hold: 5_999,
    });
    await db.query('UPDATE products SET stock_quantity = 4300, out_of_stock_hold = NULL');
    expect((await patch(id, { weight_step_g: null, stock_quantity: 4_300 })).status).toBe(409);
    expect((await patch(id, { weight_step_g: null, stock_quantity: 4 })).status).toBe(200);
    expect(await row()).toMatchObject({ stock_quantity: 4, yespos_stock: 5 });
  });

  it('the audit log shows the stock a switch of measure leads to', async () => {
    const id = await addProduct(db, category, 'guruch', { unit: 'kg', stock: 11 });
    expect((await patch(id, { weight_step_g: 500 })).status).toBe(200);
    const [audit] = await auditRows(db);
    expect(audit?.details['changes']).toEqual({
      weight_step_g: { from: null, to: 500 },
      stock_quantity: { from: 11, to: 11_000 },
    });
  });

  it('a new weight step rounds the carts down to whole steps', async () => {
    const id = await addProduct(db, category, 'yongoq', {
      unit: 'kg',
      weightStepG: 100,
      stock: 9_000,
    });
    const other = await customer(db);
    await addToCart(app, me, id, 1_300);
    await addToCart(app, other, id, 200);
    expect((await patch(id, { weight_step_g: 500 })).status).toBe(200);
    const { rows } = await db.query('SELECT quantity FROM cart_items ORDER BY quantity');
    expect(rows).toEqual([{ quantity: 500 }, { quantity: 1_000 }]);
  });

  it('lifts a hold: what YesPOS has less what open orders hold', async () => {
    const id = await linked({ stock: 12 });
    await addToCart(app, me, id, 3);
    await place(app, me);
    await db.query('UPDATE products SET stock_quantity = 0, out_of_stock_hold = 12');
    expect(await get(id)).toMatchObject({ stock_quantity: 0, out_of_stock_hold: true });

    // A form that sends the price and stock it was opened with lifts it as well.
    const lifted = await patch(id, { clear_stock_hold: true, stock_quantity: 0 });
    expect(lifted.status, await lifted.clone().text()).toBe(200);
    expect(await jsonOf(lifted)).toMatchObject({ stock_quantity: 9, out_of_stock_hold: false });
    const [audit] = await auditRows(db, "action = 'product.update'");
    expect(audit?.details['changes']).toEqual({
      stock_quantity: { from: 0, to: 9 },
      out_of_stock_hold: { from: 12, to: null },
    });
    // Nothing to lift: nothing happens.
    expect((await patch(id, { clear_stock_hold: true })).status).toBe(200);
    expect(await auditRows(db, "action = 'product.update'")).toHaveLength(1);
  });

  it('an order never makes an open form or an exported file out of date', async () => {
    const id = await linked();
    const own = await addProduct(db, category, 'nok');
    const before = [(await get(id)).updated_at, (await get(own)).updated_at];
    await addToCart(app, me, id, 2);
    await addToCart(app, me, own, 2);
    await place(app, me);
    const [managed, handMade] = [await get(id), await get(own)];
    expect([managed.stock_quantity, handMade.stock_quantity]).toEqual([3, 8]);
    expect(managed.updated_at).toBe(before[0]);
    // The stock of a product staff count themselves is a field they edit.
    expect(handMade.updated_at).not.toBe(before[1]);
  });

  it('refuses to save over a change the form has not seen', async () => {
    const id = await linked();
    const { updated_at: read } = await get(id);
    expect((await patch(id, { name_uz: 'Birinchi', expected_updated_at: read })).status).toBe(200);
    const late = await patch(id, { name_uz: 'Ikkinchi', expected_updated_at: read });
    expect(late.status).toBe(409);
    expect((await errorOf(late)).code).toBe('product_changed');
    const { name_uz, updated_at } = await get(id);
    expect(name_uz).toBe('Birinchi');
    // Any offset names the same moment.
    const shifted = updated_at.replace(/Z$/, '+00:00');
    expect((await patch(id, { sort_order: 3, expected_updated_at: shifted })).status).toBe(200);

    for (const value of ['yesterday', '2026-12-24T10:00:00', 5]) {
      const bad = await patch(id, { sort_order: 1, expected_updated_at: value });
      expect(bad.status, String(value)).toBe(422);
      expect((await errorOf(bad)).details).toMatchObject([
        { loc: ['body', 'expected_updated_at'] },
      ]);
    }
    const nothing = await patch(id, { expected_updated_at: updated_at });
    expect(nothing.status).toBe(422);
    expect((await errorOf(nothing)).details).toEqual([
      { loc: ['body'], msg: 'Value error, send at least one field' },
    ]);
  });

  it('a product someone else is writing is a 503 to retry, not a server error', async () => {
    const id = await linked();
    const impatient = createTestApp({ db: new Database(db.pool, { lockTimeoutMs: 50 }) });
    await db.tx(async (client) => {
      await client.query('SELECT 1 FROM products WHERE id = $1 FOR UPDATE', [id]);
      const busy = await adminCall(impatient, admin, 'PATCH', `/api/v1/admin/products/${id}`, {
        json: { sort_order: 1 },
      });
      expect(busy.status).toBe(503);
      expect((await errorOf(busy)).code).toBe('service_unavailable');
    });
    expect((await patch(id, { sort_order: 1 })).status).toBe(200);
  });

  it('keeps the slugs the sync files products under', async () => {
    const target = await addCategory(db, 'demo-sut');
    const update = (json: unknown) =>
      adminCall(app, admin, 'PATCH', `/api/v1/admin/categories/${target}`, { json });
    const refused = await update({ slug: 'sut', name_uz: 'Sut' });
    expect(refused.status).toBe(409);
    expect((await errorOf(refused)).code).toBe('category_slug_locked');
    expect((await update({ slug: 'demo-sut', name_uz: 'Sut' })).status).toBe(200);
    const free = await adminCall(app, admin, 'PATCH', `/api/v1/admin/categories/${category}`, {
      json: { slug: 'meva' },
    });
    expect(free.status).toBe(200);
  });
});
