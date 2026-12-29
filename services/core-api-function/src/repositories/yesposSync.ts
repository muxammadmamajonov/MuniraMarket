import type pg from 'pg';
import {
  AuditEntity,
  type AuditEntryInput,
  diffFields,
  recordAudit,
  recordAudits,
} from '../audit.ts';
import type { Database } from '../db.ts';
import { SKU_PATTERN } from '../domain/catalogCsv.ts';
import {
  cleanName,
  displayName,
  FALLBACK_CATEGORY,
  isPresentableName,
  isRestricted,
  looksRestricted,
  slugFor,
  SYNC_CATEGORIES,
  unitFor,
  weightStepFor,
  wholeGrams,
  wholeStock,
} from '../domain/yesposCatalog.ts';
import { categoryFor } from '../domain/yesposCategories.ts';
import { shelfFor } from '../domain/yesposSubcategories.ts';
import type {
  UnreadableRecords,
  YesposPagination,
  YesposProduct,
  YesposProductInfo,
} from '../integrations/yespos/client.ts';
import { inProductMeasure } from './catalog.ts';

/**
 * Keeps `products` in step with the shop's YesPOS catalogue.
 *
 * Who owns what, for a product with a `yespos_id`:
 * - YesPOS: `price_uzs` and `stock_quantity`, overwritten on every run;
 * - the admin panel: everything else (names, category, photo, unit, visibility, safety stock).
 *   It is filled in once, when the product is created, and never touched again. Archived
 *   products stay archived, and products without a `yespos_id` are never touched. The exception
 *   is `old_price_uzs`, cleared when the new price is no longer below it.
 *
 * New products are visible at once, except those whose name looks like alcohol or tobacco.
 *
 * Stock: YesPOS does not know about online orders until staff ring them up, so the units of
 * every open order (grams, for goods sold by weight: ADR 0020) are subtracted from its figure;
 * otherwise each run would hand reserved goods back to the storefront. YesPOS's own figure is
 * kept in `yespos_stock` (0 when the product is missing or unpriced there): when it is below what
 * open orders hold, `stock_quantity` is 0 and a cancelled or shortened order may give back only
 * what YesPOS really has (see `orders.ts`). A product staff marked out of stock stays at 0 until
 * YesPOS reports a delivery (`out_of_stock_hold`, ADR 0018).
 *
 * Safe to repeat and to overlap: one run at a time (advisory lock), only rows that differ are
 * locked or written, and a suspiciously short upstream answer changes nothing. A record that
 * could not be read leaves its product as it is.
 */

const SYNC_LOCK = 4_242_002;
/** Below this share of the linked products, the upstream answer is treated as broken. */
const MIN_UPSTREAM_SHARE = 0.8;
const INSERT_BATCH = 500;
const MAX_PRICE_UZS = 1_000_000_000;
const SYSTEM = { userId: null, role: 'admin' } as const;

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
  /** Of `created`: added hidden, because the name looks like alcohol or tobacco. */
  hidden: number;
  /** New products that could not be added: SKU or slug taken. */
  skipped: number;
}

export type SyncOutcome =
  ({ status: 'ok' } & SyncCounts) | { status: 'busy' | 'incomplete_upstream'; upstream: number };

/** Whether the price list itself says that it holds more products than it sent. */
export function isPartialList(info: {
  items: readonly YesposProductInfo[];
  unreadable: UnreadableRecords;
  pagination: YesposPagination | null;
}): boolean {
  return (info.pagination?.total_items ?? 0) > info.items.length + info.unreadable.count;
}

/**
 * The products to leave as they are, because their record could not be read. A record without a
 * product id (a whole category, say) does not name its products: they are the ones that only the
 * other half still names.
 */
export function unreadableProducts(
  catalog: { products: readonly YesposProduct[]; unreadable: UnreadableRecords },
  info: { items: readonly YesposProductInfo[]; unreadable: UnreadableRecords },
): number[] {
  const named = catalog.products.map((product) => product.id);
  const priced = info.items.map((item) => item.product_id);
  const nameless = ({ count, ids }: UnreadableRecords) => count > ids.length;
  const without = (ids: readonly number[], others: readonly number[]) => {
    const known = new Set(others);
    return ids.filter((id) => !known.has(id));
  };
  return [
    ...new Set([
      ...catalog.unreadable.ids,
      ...info.unreadable.ids,
      ...(nameless(catalog.unreadable) ? without(priced, named) : []),
      ...(nameless(info.unreadable) ? without(named, priced) : []),
    ]),
  ];
}

/** Joins the catalogue with prices and stock; a product without either half is left out. */
export function joinUpstream(
  products: readonly YesposProduct[],
  infos: readonly YesposProductInfo[],
): UpstreamProduct[] {
  const infoById = new Map(infos.map((info) => [info.product_id, info]));
  const result = new Map<number, UpstreamProduct>();
  for (const product of products) {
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
 * Linked products whose price, stock or hold should change. $1 ids, $2 prices, $3 whole stock, $4
 * the same stock in whole grams (for products sold by weight), $5 ids to leave as they are.
 * Not in the answer, or without a price there: the last price stays and the stock becomes 0.
 * Marked out of stock by staff: 0 until YesPOS has more than `out_of_stock_hold`. A lower figure
 * there lowers the hold (sold units being rung up), so that the next delivery is seen as one.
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
           (CASE WHEN u.price > 0 AND h.hold IS NULL
                 THEN GREATEST(m.stock - COALESCE(r.quantity, 0), 0) ELSE 0 END)::int AS stock,
           (CASE WHEN u.price > 0 THEN m.stock ELSE 0 END)::int AS yespos_stock,
           h.hold
      FROM products p
      LEFT JOIN upstream u ON u.yespos_id = p.yespos_id
      LEFT JOIN reserved r ON r.product_id = p.id
     CROSS JOIN LATERAL (
       SELECT CASE WHEN p.weight_step_g IS NULL THEN u.units ELSE u.grams END AS stock
     ) m
     CROSS JOIN LATERAL (
       SELECT CASE WHEN p.out_of_stock_hold IS NULL OR m.stock > p.out_of_stock_hold THEN NULL
                   ELSE LEAST(p.out_of_stock_hold, m.stock) END AS hold
     ) h
     WHERE p.yespos_id IS NOT NULL AND p.archived_at IS NULL
       AND p.yespos_id <> ALL($5::int[])
  )`;
const DIFFERS = `(p.price_uzs <> t.price_uzs OR p.stock_quantity IS DISTINCT FROM t.stock
                  OR p.yespos_stock IS DISTINCT FROM t.yespos_stock
                  OR p.out_of_stock_hold IS DISTINCT FROM t.hold)`;

/** What the audit log needs to know about an updated product. */
interface UpdatedRow {
  id: string;
  sku: string;
  price_from: number;
  price_to: number;
  old_price_from: number | null;
  old_price_to: number | null;
  stock_from: number | null;
  stock_to: number;
  hold_from: number | null;
  hold_to: number | null;
}

async function updateLinked(
  client: pg.PoolClient,
  items: readonly UpstreamProduct[],
  untouched: readonly number[],
): Promise<number> {
  const params = [
    items.map((item) => item.yesposId),
    items.map((item) => item.price),
    items.map((item) => wholeStock(item.stock)),
    items.map((item) => wholeGrams(item.stock)),
    untouched,
  ];
  const { rows } = await client.query<{ id: string }>(
    `${CHANGED}
     SELECT p.id::text AS id FROM products p JOIN target t ON t.id = p.id
      WHERE ${DIFFERS} ORDER BY p.id FOR UPDATE OF p`,
    params,
  );
  if (rows.length === 0) return 0;
  // A second statement on purpose: it sees orders committed while the locks were being taken.
  // `updated_at` stays: it tells an admin's open form or exported file that a field staff edit
  // has changed, and these are not such fields.
  const updated = await client.query<UpdatedRow>(
    `${CHANGED}
     UPDATE products p
        SET price_uzs = t.price_uzs,
            stock_quantity = t.stock,
            yespos_stock = t.yespos_stock,
            out_of_stock_hold = t.hold,
            old_price_uzs = CASE WHEN p.old_price_uzs > t.price_uzs THEN p.old_price_uzs END
       FROM target t JOIN products b ON b.id = t.id
      WHERE t.id = p.id AND p.id = ANY($6::uuid[]) AND ${DIFFERS}
      RETURNING p.id::text AS id, p.sku,
                b.price_uzs AS price_from, p.price_uzs AS price_to,
                b.old_price_uzs AS old_price_from, p.old_price_uzs AS old_price_to,
                b.stock_quantity AS stock_from, p.stock_quantity AS stock_to,
                b.out_of_stock_hold AS hold_from, p.out_of_stock_hold AS hold_to`,
    [...params, rows.map((row) => row.id)],
  );
  await recordAudits(client, SYSTEM, updated.rows.flatMap(auditOf));
  return updated.rows.length;
}

/**
 * A row for a new price, and for a hold that ended (the product is on sale again). Stock alone
 * moves with every sale in the shop and is left out.
 */
function auditOf(row: UpdatedRow): AuditEntryInput[] {
  const released = row.hold_from !== null && row.hold_to === null;
  const changes = {
    ...diffFields(
      { price_uzs: row.price_from, old_price_uzs: row.old_price_from },
      { price_uzs: row.price_to, old_price_uzs: row.old_price_to },
    ),
    ...(released
      ? diffFields(
          { stock_quantity: row.stock_from, out_of_stock_hold: row.hold_from },
          { stock_quantity: row.stock_to, out_of_stock_hold: row.hold_to },
        )
      : {}),
  };
  if (Object.keys(changes).length === 0) return [];
  return [
    {
      action: 'product.update',
      entityType: AuditEntity.PRODUCT,
      entityId: row.id,
      changes,
      extra: { source: 'yespos', sku: row.sku },
    },
  ];
}

/** Photographs of each aisle's own products, uploaded to the image host (not in this repository). */
const categoryPhoto = (slug: string) => `https://img.muniramarket.uz/categories/${slug}-m1.webp`;

/** Adds the sync's own categories that do not exist yet. */
async function createCategories(client: pg.PoolClient): Promise<void> {
  const { rows } = await client.query<{ id: string; slug: string }>(
    `INSERT INTO categories (slug, name_uz, name_ru, name_en, image_url, sort_order)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::int[])
     ON CONFLICT (slug) DO NOTHING
     RETURNING id::text AS id, slug`,
    [
      SYNC_CATEGORIES.map((category) => category.slug),
      SYNC_CATEGORIES.map((category) => category.name_uz),
      SYNC_CATEGORIES.map((category) => category.name_ru),
      SYNC_CATEGORIES.map((category) => category.name_en),
      SYNC_CATEGORIES.map((category) => categoryPhoto(category.slug)),
      SYNC_CATEGORIES.map((category) => category.sort_order),
    ],
  );
  await recordAudits(
    client,
    SYSTEM,
    rows.map(({ id, slug }) => ({
      action: 'category.create',
      entityType: AuditEntity.CATEGORY,
      entityId: id,
      changes: { slug: [null, slug] },
      extra: { source: 'yespos' },
    })),
  );
}

/** A SKU made from the YesPOS id, for a product whose own is missing, malformed or taken. */
const ownSku = (item: UpstreamProduct) => `YP-${String(item.yesposId)}`;

async function createMissing(
  client: pg.PoolClient,
  items: readonly UpstreamProduct[],
): Promise<{ created: number; hidden: number; skipped: number }> {
  const { rows } = await client.query<{ yespos_id: number }>(
    'SELECT yespos_id FROM products WHERE yespos_id IS NOT NULL',
  );
  const linked = new Set(rows.map((row) => row.yespos_id));
  const missing = items.filter((item) => !linked.has(item.yesposId) && isListable(item));
  if (missing.length === 0) return { created: 0, hidden: 0, skipped: 0 };
  await createCategories(client);

  const added = new Set<number>();
  const left = () => missing.filter((item) => !added.has(item.yesposId));
  for (const id of await insertProducts(client, missing, (item) =>
    SKU_PATTERN.test(item.sku) ? item.sku : ownSku(item),
  )) {
    added.add(id);
  }
  // The till's SKU may belong to a product typed in by hand, or to two goods at once.
  for (const id of await insertProducts(client, left(), ownSku)) added.add(id);
  return {
    created: added.size,
    hidden: missing.filter((item) => added.has(item.yesposId) && looksRestricted(item.name)).length,
    skipped: left().length,
  };
}

/** Inserts what does not collide with an existing product; answers the YesPOS ids added. */
async function insertProducts(
  client: pg.PoolClient,
  items: readonly UpstreamProduct[],
  skuOf: (item: UpstreamProduct) => string,
): Promise<number[]> {
  const added: number[] = [];
  for (let start = 0; start < items.length; start += INSERT_BATCH) {
    const batch = items.slice(start, start + INSERT_BATCH);
    const sales = batch.map(sale);
    const aisles = batch.map((item) => categoryFor(item.name, item.classcode));
    const { rows } = await client.query<{ yespos_id: number }>(
      `INSERT INTO products (yespos_id, sku, slug, name_uz, name_ru, unit, price_uzs,
                             stock_quantity, yespos_stock, category_id, weight_step_g,
                             is_active)
       SELECT n.yespos_id, n.sku, n.slug, n.name_uz, n.name_ru, n.unit::unit, n.price, n.stock,
              n.stock, COALESCE(s.id, c.id, (SELECT id FROM categories WHERE slug = $10)),
              n.weight_step_g, n.is_active
         FROM unnest($1::int[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[],
                     $7::bigint[], $8::int[], $9::text[], $11::int[], $12::bool[],
                     $13::text[])
              AS n(yespos_id, sku, slug, name_uz, name_ru, unit, price, stock, category,
                   weight_step_g, is_active, shelf)
         LEFT JOIN categories c ON c.slug = n.category
         LEFT JOIN categories s ON s.slug = n.shelf AND s.parent_id = c.id AND s.is_active
        ORDER BY n.yespos_id
       ON CONFLICT DO NOTHING
       RETURNING yespos_id`,
      [
        batch.map((item) => item.yesposId),
        batch.map(skuOf),
        batch.map((item) => slugFor(item.name, item.yesposId)),
        batch.map((item) => displayName(item.name, 'uz')),
        batch.map((item) => displayName(item.name, 'ru')),
        sales.map(({ unit }) => unit),
        batch.map((item) => item.price),
        sales.map(({ stock }) => stock),
        aisles,
        FALLBACK_CATEGORY,
        sales.map(({ step }) => step),
        batch.map((item) => !looksRestricted(item.name)),
        batch.map((item, index) => shelfFor(aisles[index] ?? FALLBACK_CATEGORY, item.name)),
      ],
    );
    added.push(...rows.map((row) => row.yespos_id));
  }
  return added;
}

/** One transaction: every change and its audit row, or nothing. */
export function applyYesposCatalog(
  db: Database,
  items: readonly UpstreamProduct[],
  /** YesPOS ids whose record could not be read. */
  untouched: readonly number[] = [],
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

    const updated = await updateLinked(client, items, untouched);
    const { created, hidden, skipped } = await createMissing(client, items);
    const unchanged = linked - updated;
    if (created + updated > 0) {
      await recordAudit(client, SYSTEM, {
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
      });
    }
    return { status: 'ok', upstream, created, updated, unchanged, hidden, skipped };
  });
}
