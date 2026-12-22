import type pg from 'pg';
import { AuditEntity, recordAudit } from '../audit.ts';
import type { Database } from '../db.ts';
import {
  cleanName,
  displayName,
  FALLBACK_CATEGORY,
  isPresentableName,
  isRestricted,
  slugFor,
  SYNC_CATEGORIES,
  unitFor,
  weightStepFor,
  wholeGrams,
  wholeStock,
} from '../domain/yesposCatalog.ts';
import { categoryFor } from '../domain/yesposCategories.ts';
import { kindPhotoFor } from '../domain/yesposImages.ts';
import type { YesposCategory, YesposProductInfo } from '../integrations/yespos/client.ts';
import { inProductMeasure } from './catalog.ts';

/**
 * Keeps `products` in step with the shop's YesPOS catalogue.
 *
 * Who owns what, for a product with a `yespos_id`:
 * - YesPOS: `price_uzs` and `stock_quantity`, overwritten on every run;
 * - the admin panel: everything else (names, category, photo, unit, visibility, safety stock).
 *   It is filled in once, when the product is created, and never touched again. Archived
 *   products stay archived, and products without a `yespos_id` are never touched.
 *
 * Stock: YesPOS does not know about online orders until staff ring them up, so the units of
 * every open order (grams, for goods sold by weight: ADR 0020) are subtracted from its figure; otherwise each run would hand reserved goods
 * back to the storefront. YesPOS's own figure is kept in `yespos_stock` (0 when the product is
 * missing or unpriced there): when it is below what open orders hold, `stock_quantity` is 0 and
 * a cancelled or shortened order may give back only what YesPOS really has (see `orders.ts`).
 *
 * Safe to repeat and to overlap: one run at a time (advisory lock), only rows that differ are
 * locked or written, and a suspiciously short upstream answer changes nothing.
 */

const SYNC_LOCK = 4_242_002;
/** Below this share of the linked products, the upstream answer is treated as broken. */
const MIN_UPSTREAM_SHARE = 0.5;
const INSERT_BATCH = 500;
const MAX_PRICE_UZS = 1_000_000_000;

export interface UpstreamProduct {
  yesposId: number;
  sku: string;
  name: string;
  classcode: string | null;
  /** Whole so'm; 0 means "no price set" and the product cannot be sold. */
  price: number;
  /** Raw POS stock: may be negative or fractional. */
  stock: number;
}

export interface SyncCounts {
  upstream: number;
  created: number;
  updated: number;
  unchanged: number;
}

export type SyncOutcome =
  ({ status: 'ok' } & SyncCounts) | { status: 'busy' | 'incomplete_upstream'; upstream: number };

/** Joins the catalogue with prices and stock; a product without either half is left out. */
export function joinUpstream(
  categories: readonly YesposCategory[],
  infos: readonly YesposProductInfo[],
): UpstreamProduct[] {
  const infoById = new Map(infos.map((info) => [info.product_id, info]));
  const result = new Map<number, UpstreamProduct>();
  for (const product of categories.flatMap((category) => category.products ?? [])) {
    const info = infoById.get(product.id);
    if (info === undefined) continue;
    const price = Math.round(info.price);
    result.set(product.id, {
      yesposId: product.id,
      sku: product.sku?.trim() ?? '',
      name: cleanName(product.name),
      classcode: product.classcode ?? null,
      price: price > 0 && price <= MAX_PRICE_UZS ? price : 0,
      stock: info.stock,
    });
  }
  return [...result.values()];
}

/** How a new product is sold: by the piece, or by weight with its stock in grams (ADR 0020). */
function sale(item: UpstreamProduct): { unit: 'kg' | 'piece'; step: number | null; stock: number } {
  if (unitFor(item.name, item.stock) === 'piece') {
    return { unit: 'piece', step: null, stock: wholeStock(item.stock) };
  }
  const step = weightStepFor(item.price);
  const grams = wholeGrams(item.stock);
  return { unit: 'kg', step, stock: grams >= step ? grams : 0 };
}

/** Worth a new product page: sellable now, recognisable by name, and allowed online. */
function isListable(item: UpstreamProduct): boolean {
  return (
    item.price > 0 &&
    sale(item).stock > 0 &&
    isPresentableName(item.name) &&
    !isRestricted(item.classcode)
  );
}

/**
 * Linked products whose price or stock should change. $1 ids, $2 prices, $3 whole stock, $4 the same
 * stock in whole grams (for products sold by weight).
 * Not in the answer, or without a price there: the last price stays and the stock becomes 0.
 */
const CHANGED = `
  WITH upstream AS (
    SELECT * FROM unnest($1::int[], $2::bigint[], $3::int[], $4::int[])
                    AS u(yespos_id, price, units, grams)
  ), reserved AS (
    SELECT i.product_id, sum(${inProductMeasure('i.quantity', 'i.weighed')}) AS quantity
      FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id
     WHERE o.status NOT IN ('DELIVERED', 'CANCELLED')
     GROUP BY i.product_id
  ), target AS (
    SELECT p.id,
           CASE WHEN u.price > 0 THEN u.price ELSE p.price_uzs END AS price_uzs,
           (CASE WHEN u.price > 0
                 THEN GREATEST(m.stock - COALESCE(r.quantity, 0), 0) ELSE 0 END)::int AS stock,
           (CASE WHEN u.price > 0 THEN m.stock ELSE 0 END)::int AS yespos_stock
      FROM products p
      LEFT JOIN upstream u ON u.yespos_id = p.yespos_id
      LEFT JOIN reserved r ON r.product_id = p.id
     CROSS JOIN LATERAL (
       SELECT CASE WHEN p.weight_step_g IS NULL THEN u.units ELSE u.grams END AS stock
     ) m
     WHERE p.yespos_id IS NOT NULL AND p.archived_at IS NULL
  )`;
const DIFFERS = `(p.price_uzs <> t.price_uzs OR p.stock_quantity IS DISTINCT FROM t.stock
                  OR p.yespos_stock IS DISTINCT FROM t.yespos_stock)`;

async function updateLinked(
  client: pg.PoolClient,
  items: readonly UpstreamProduct[],
): Promise<number> {
  const params = [
    items.map((item) => item.yesposId),
    items.map((item) => item.price),
    items.map((item) => wholeStock(item.stock)),
    items.map((item) => wholeGrams(item.stock)),
  ];
  const { rows } = await client.query<{ id: string }>(
    `${CHANGED}
     SELECT p.id::text AS id FROM products p JOIN target t ON t.id = p.id
      WHERE ${DIFFERS} ORDER BY p.id FOR UPDATE OF p`,
    params,
  );
  if (rows.length === 0) return 0;
  // A second statement on purpose: it sees orders committed while the locks were being taken.
  const { rowCount } = await client.query(
    `${CHANGED}
     UPDATE products p
        SET price_uzs = t.price_uzs,
            stock_quantity = t.stock,
            yespos_stock = t.yespos_stock,
            old_price_uzs = CASE WHEN p.old_price_uzs > t.price_uzs THEN p.old_price_uzs END,
            updated_at = now()
       FROM target t
      WHERE t.id = p.id AND p.id = ANY($5::uuid[]) AND ${DIFFERS}`,
    [...params, rows.map((row) => row.id)],
  );
  return rowCount ?? 0;
}

async function createMissing(
  client: pg.PoolClient,
  items: readonly UpstreamProduct[],
): Promise<number> {
  const { rows } = await client.query<{ yespos_id: number }>(
    'SELECT yespos_id FROM products WHERE yespos_id IS NOT NULL',
  );
  const linked = new Set(rows.map((row) => row.yespos_id));
  const missing = items.filter((item) => !linked.has(item.yesposId) && isListable(item));
  if (missing.length === 0) return 0;

  await client.query(
    `INSERT INTO categories (slug, name_uz, name_ru, name_en, image_url, sort_order)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::int[])
     ON CONFLICT (slug) DO NOTHING`,
    [
      SYNC_CATEGORIES.map((category) => category.slug),
      SYNC_CATEGORIES.map((category) => category.name_uz),
      SYNC_CATEGORIES.map((category) => category.name_ru),
      SYNC_CATEGORIES.map((category) => category.name_en),
      SYNC_CATEGORIES.map((category) => `/categories/${category.slug}.webp`),
      SYNC_CATEGORIES.map((category) => category.sort_order),
    ],
  );

  let created = 0;
  for (let start = 0; start < missing.length; start += INSERT_BATCH) {
    const batch = missing.slice(start, start + INSERT_BATCH);
    const sales = batch.map(sale);
    // ON CONFLICT: the SKU may already belong to a product an admin typed in by hand.
    const { rowCount } = await client.query(
      `INSERT INTO products (yespos_id, sku, slug, name_uz, name_ru, unit, price_uzs,
                             stock_quantity, yespos_stock, image_url, category_id, weight_step_g)
       SELECT n.yespos_id, n.sku, n.slug, n.name_uz, n.name_ru, n.unit::unit, n.price, n.stock,
              n.stock, n.image_url, COALESCE(c.id, (SELECT id FROM categories WHERE slug = $11)),
              n.weight_step_g
         FROM unnest($1::int[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[],
                     $7::bigint[], $8::int[], $9::text[], $10::text[], $12::int[])
              AS n(yespos_id, sku, slug, name_uz, name_ru, unit, price, stock, image_url, category,
                   weight_step_g)
         LEFT JOIN categories c ON c.slug = n.category
       ON CONFLICT DO NOTHING`,
      [
        batch.map((item) => item.yesposId),
        batch.map((item) =>
          item.sku === '' || item.sku.length > 64 ? `YP-${String(item.yesposId)}` : item.sku,
        ),
        batch.map((item) => slugFor(item.name, item.yesposId)),
        batch.map((item) => displayName(item.name, 'uz')),
        batch.map((item) => displayName(item.name, 'ru')),
        sales.map(({ unit }) => unit),
        batch.map((item) => item.price),
        sales.map(({ stock }) => stock),
        batch.map((item) => kindPhotoFor(item.name)),
        batch.map((item) => categoryFor(item.name, item.classcode)),
        FALLBACK_CATEGORY,
        sales.map(({ step }) => step),
      ],
    );
    created += rowCount ?? 0;
  }
  return created;
}

/** One transaction: every change and its audit row, or nothing. */
export function applyYesposCatalog(
  db: Database,
  items: readonly UpstreamProduct[],
): Promise<SyncOutcome> {
  const upstream = items.length;
  return db.tx<SyncOutcome>(async (client) => {
    const lock = await client.query<{ locked: boolean }>(
      'SELECT pg_try_advisory_xact_lock($1) AS locked',
      [SYNC_LOCK],
    );
    if (lock.rows[0]?.locked !== true) return { status: 'busy', upstream };

    // Coverage is measured on the linked products the answer names: new or unrelated rows do
    // not make up for linked ones that are missing (those would all drop to stock 0).
    const { rows } = await client.query<{ linked: number; answered: number }>(
      `SELECT count(*)::int AS linked,
              count(*) FILTER (WHERE yespos_id = ANY($1::int[]))::int AS answered
         FROM products
        WHERE yespos_id IS NOT NULL AND archived_at IS NULL`,
      [items.map((item) => item.yesposId)],
    );
    const linked = rows[0]?.linked ?? 0;
    const answered = rows[0]?.answered ?? 0;
    if (upstream === 0 || answered < linked * MIN_UPSTREAM_SHARE) {
      return { status: 'incomplete_upstream', upstream };
    }

    const updated = await updateLinked(client, items);
    const created = await createMissing(client, items);
    const unchanged = linked - updated;
    if (created + updated > 0) {
      await recordAudit(
        client,
        { userId: null, role: 'admin' },
        {
          action: 'catalog.import',
          entityType: AuditEntity.CATALOG,
          entityId: 'yespos',
          extra: {
            source: 'yespos',
            rows: upstream,
            creates: created,
            updates: updated,
            unchanged,
          },
        },
      );
    }
    return { status: 'ok', upstream, created, updated, unchanged };
  });
}
