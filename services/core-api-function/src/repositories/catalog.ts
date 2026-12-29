/**
 * Public catalog reads (port of services/api/app/repositories/catalog.py).
 *
 * Visibility rule used everywhere: a category is *visible* when it and every ancestor is active; a
 * product is *visible* when it is active and its category is visible. An inactive category
 * therefore hides its whole subtree and all products in it.
 */
import type { Queryable } from '../db.ts';
import { productSearch, type ProductSearch } from '../domain/search.ts';

export const PRODUCT_SORTS = ['newest', 'price_asc', 'price_desc', 'name', 'relevance'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export const UNITS = ['piece', 'kg', 'g', 'l', 'ml'] as const;
export type Unit = (typeof UNITS)[number];

/** Unknown slug, or the category (or one of its ancestors) is inactive. */
export class CategoryNotFoundError extends Error {
  constructor() {
    super('category not found');
    this.name = 'CategoryNotFoundError';
  }
}

export interface CategoryNodeRecord {
  id: string;
  slug: string;
  name_uz: string;
  name_ru: string;
  name_en: string | null;
  image_url: string | null;
  sort_order: number;
  children: CategoryNodeRecord[];
}

export interface CategoryRefRecord {
  id: string;
  slug: string;
  name_uz: string;
  name_ru: string;
  name_en: string | null;
}

export interface ProductSummaryRecord {
  id: string;
  slug: string;
  sku: string;
  name_uz: string;
  name_ru: string;
  name_en: string | null;
  unit: Unit;
  /**
   * Grams per step for goods sold by weight (ADR 0020): quantities and stock are grams and the
   * price is per kg. `null`: sold by the piece.
   */
  weight_step_g: number | null;
  price_uzs: number;
  old_price_uzs: number | null;
  stock_quantity: number | null;
  image_url: string | null;
  category_id: string;
}

export interface ProductDetailRecord {
  summary: ProductSummaryRecord;
  description_uz: string | null;
  description_ru: string | null;
  brand: string | null;
  category: CategoryRefRecord;
}

export interface ProductPageRecord {
  items: ProductSummaryRecord[];
  total: number;
}

// --- pure helpers --------------------------------------------------------------------------------

export interface CategoryRow {
  id: string;
  parent_id: string | null;
  slug: string;
  name_uz: string;
  name_ru: string;
  name_en: string | null;
  image_url: string | null;
  sort_order: number;
}

/**
 * Nest already-ordered rows under their parents, keeping the given order at every level. Rows
 * whose parent is not part of `rows` are dropped (they are not reachable from a root).
 */
export function buildCategoryTree(rows: readonly CategoryRow[]): CategoryNodeRecord[] {
  const byParent = new Map<string | null, CategoryRow[]>();
  for (const row of rows) {
    const siblings = byParent.get(row.parent_id);
    if (siblings) siblings.push(row);
    else byParent.set(row.parent_id, [row]);
  }
  const nodes = (parentId: string | null): CategoryNodeRecord[] =>
    (byParent.get(parentId) ?? []).map((row) => ({
      id: row.id,
      slug: row.slug,
      name_uz: row.name_uz,
      name_ru: row.name_ru,
      name_en: row.name_en,
      image_url: row.image_url,
      sort_order: row.sort_order,
      children: nodes(row.id),
    }));
  return nodes(null);
}

export function totalPages(total: number, pageSize: number): number {
  return Math.ceil(total / pageSize);
}

// --- SQL building blocks (shared with the cart and order repositories) ---------------------------

/**
 * `WITH RECURSIVE visible_category(id, parent_id, slug)`: categories that are active with all
 * ancestors active (walked from the roots down). Prefix a statement with it.
 */
export const VISIBLE_CATEGORY_CTE = `visible_category AS (
    SELECT c.id, c.parent_id, c.slug FROM categories c
     WHERE c.parent_id IS NULL AND c.is_active
    UNION ALL
    SELECT c.id, c.parent_id, c.slug FROM categories c
      JOIN visible_category v ON c.parent_id = v.id
     WHERE c.is_active
  )`;

/** Boolean SQL: product `alias` is visible (needs `VISIBLE_CATEGORY_CTE`). */
export function productIsVisible(alias = 'p'): string {
  return `(${alias}.is_active AND ${alias}.category_id IN (SELECT id FROM visible_category))`;
}

/**
 * SQL twin of `sellableQuantity` (ADR 0018): `NULL` while stock is not tracked, else
 * `stock_quantity - safety_stock`, never below 0, in whole steps for goods sold by weight.
 */
export function sellableStockSql(alias = 'p'): string {
  return (
    `(CASE WHEN ${alias}.stock_quantity IS NULL THEN NULL ` +
    `ELSE GREATEST(${alias}.stock_quantity - ${alias}.safety_stock, 0) ` +
    `/ COALESCE(${alias}.weight_step_g, 1) * COALESCE(${alias}.weight_step_g, 1) END)`
  );
}

/**
 * SQL: `quantity` of an order line in the measure product `p` is sold in now. A line keeps the
 * measure it was ordered in (`weighed`: grams, else whole units), and an admin may since have
 * switched the product to or from sale by weight (ADR 0020). Rounded up, so that converting a
 * reservation never frees goods that an order still holds.
 */
export function inProductMeasure(quantity: string, weighed: string): string {
  return (
    `(CASE WHEN p.weight_step_g IS NULL AND ${weighed} THEN ceil(${quantity} / 1000.0)::int4 ` +
    `WHEN p.weight_step_g IS NOT NULL AND NOT ${weighed} THEN ${quantity} * 1000 ` +
    `ELSE ${quantity} END)`
  );
}

/**
 * Columns of `ProductSummaryRecord` for product alias `alias`. `stock_quantity` is the SELLABLE
 * quantity (`sellableStockSql`), never the physical stock: the storefront sells, shows and
 * validates against what is left after the safety stock.
 */
export function productSummaryColumns(alias = 'p'): string {
  return [
    `${alias}.id::text AS id`,
    `${alias}.slug`,
    `${alias}.sku`,
    `${alias}.name_uz`,
    `${alias}.name_ru`,
    `${alias}.name_en`,
    `${alias}.unit::text AS unit`,
    `${alias}.weight_step_g`,
    `${alias}.price_uzs`,
    `${alias}.old_price_uzs`,
    `${sellableStockSql(alias)} AS stock_quantity`,
    `${alias}.image_url`,
    `${alias}.category_id::text AS category_id`,
  ].join(', ');
}

/** Build a record from any row selecting `productSummaryColumns()`. */
export function summaryFromRow(row: Record<string, unknown>): ProductSummaryRecord {
  return {
    id: row['id'] as string,
    slug: row['slug'] as string,
    sku: row['sku'] as string,
    name_uz: row['name_uz'] as string,
    name_ru: row['name_ru'] as string,
    name_en: row['name_en'] as string | null,
    unit: row['unit'] as Unit,
    weight_step_g: row['weight_step_g'] as number | null,
    price_uzs: row['price_uzs'] as number,
    old_price_uzs: row['old_price_uzs'] as number | null,
    stock_quantity: row['stock_quantity'] as number | null,
    image_url: row['image_url'] as string | null,
    category_id: row['category_id'] as string,
  };
}

/** Sold-out products after the ones that can be bought. */
const SOLD_OUT_LAST = `(${sellableStockSql()} = 0) IS TRUE`;

/** Every ordering ends with `id` so pages never overlap or skip equal-keyed rows. */
const ORDER_BY: Readonly<Record<Exclude<ProductSort, 'relevance'>, string>> = {
  newest: `${SOLD_OUT_LAST}, p.created_at DESC, p.id DESC`,
  price_asc: 'p.price_uzs ASC, p.id ASC',
  price_desc: 'p.price_uzs DESC, p.id ASC',
  name: 'p.name_uz ASC, p.id ASC',
};

// --- queries -------------------------------------------------------------------------------------

export async function listCategoryTree(db: Queryable): Promise<CategoryNodeRecord[]> {
  const { rows } = await db.query<CategoryRow>(
    `WITH RECURSIVE ${VISIBLE_CATEGORY_CTE}
     SELECT c.id::text AS id, c.parent_id::text AS parent_id, c.slug, c.name_uz, c.name_ru,
            c.name_en, c.image_url, c.sort_order
       FROM categories c JOIN visible_category v ON v.id = c.id
      ORDER BY c.sort_order, c.name_uz, c.id`,
  );
  return buildCategoryTree(rows);
}

export interface ListProductsOptions {
  categorySlug: string | null;
  query: string | null;
  inStockOnly: boolean;
  /** Only products whose old price is above the current one (a discount). */
  onSaleOnly?: boolean;
  /** `null`: best match for a search, newest otherwise. */
  sort: ProductSort | null;
  page: number;
  pageSize: number;
}

/**
 * Active products in visible categories, with stable pagination. Throws `CategoryNotFoundError`
 * for an unknown or hidden `categorySlug`. `inStockOnly` keeps untracked products
 * (`stock_quantity IS NULL`) and tracked ones with sellable stock left (above the safety stock),
 * the same rule as `isInStock`.
 */
export async function listProducts(
  db: Queryable,
  options: ListProductsOptions,
): Promise<ProductPageRecord> {
  const params: unknown[] = [];
  const conditions = ['p.is_active'];
  let ctes = VISIBLE_CATEGORY_CTE;

  if (options.categorySlug === null) {
    conditions.push('p.category_id IN (SELECT id FROM visible_category)');
  } else {
    const found = await db.query<{ id: string }>(
      `WITH RECURSIVE ${VISIBLE_CATEGORY_CTE}
       SELECT id::text AS id FROM visible_category WHERE slug = $1`,
      [options.categorySlug],
    );
    const categoryId = found.rows[0]?.id;
    if (categoryId === undefined) throw new CategoryNotFoundError();
    params.push(categoryId);
    // The category and all of its visible descendants (a recursive walk over `visible`).
    ctes += `, subtree AS (
        SELECT v.id FROM visible_category v WHERE v.id = $${params.length}::uuid
        UNION ALL
        SELECT v.id FROM visible_category v JOIN subtree s ON v.parent_id = s.id
      )`;
    conditions.push('p.category_id IN (SELECT id FROM subtree)');
  }

  let search: ProductSearch | null = null;
  if (options.query !== null) {
    // Among everything on sale, whatever the filters: they narrow a search, never widen it.
    search = productSearch(
      options.query,
      { scope: productIsVisible(), codes: ['p.sku'] },
      (value) => `$${params.push(value)}`,
    );
    ctes += `, ${search.ctes}`;
  }
  if (options.inStockOnly) {
    conditions.push(`(p.stock_quantity IS NULL OR ${sellableStockSql()} > 0)`);
  }
  if (options.onSaleOnly === true) conditions.push('p.old_price_uzs > p.price_uzs');

  const from = `products p ${search?.join ?? ''}`;
  const where = conditions.join(' AND ');
  const counted = await db.query<{ total: number }>(
    `WITH RECURSIVE ${ctes} SELECT count(*)::int8 AS total FROM ${from} WHERE ${where}`,
    params,
  );
  const total = counted.rows[0]?.total ?? 0;
  const offset = (options.page - 1) * options.pageSize;
  if (offset >= total) return { items: [], total };

  const sort = options.sort ?? 'relevance';
  let orderBy: string;
  if (sort !== 'relevance') orderBy = ORDER_BY[sort];
  else if (search === null) orderBy = ORDER_BY.newest;
  else {
    // A short name is the thing itself ("Qizil kartoshka"), a long one is made with it.
    orderBy = `${search.rank}, ${SOLD_OUT_LAST}, length(p.name_uz), p.created_at DESC, p.id DESC`;
  }
  const limitParam = params.length + 1;
  const { rows } = await db.query(
    `WITH RECURSIVE ${ctes}
     SELECT ${productSummaryColumns()} FROM ${from} WHERE ${where}
      ORDER BY ${orderBy}
      LIMIT $${limitParam} OFFSET $${limitParam + 1}`,
    [...params, options.pageSize, offset],
  );
  return { items: rows.map(summaryFromRow), total };
}

/** One visible product, or `null` (missing, inactive, or in a hidden category). */
export async function getProductBySlug(
  db: Queryable,
  slug: string,
): Promise<ProductDetailRecord | null> {
  const { rows } = await db.query(
    `WITH RECURSIVE ${VISIBLE_CATEGORY_CTE}
     SELECT ${productSummaryColumns()}, p.description_uz, p.description_ru, p.brand,
            c.slug AS category_slug, c.name_uz AS category_name_uz, c.name_ru AS category_name_ru,
            c.name_en AS category_name_en
       FROM products p JOIN categories c ON c.id = p.category_id
      WHERE p.slug = $1 AND ${productIsVisible()}
      LIMIT 1`,
    [slug],
  );
  const row = rows[0];
  if (row === undefined) return null;
  const summary = summaryFromRow(row);
  return {
    summary,
    description_uz: row['description_uz'] as string | null,
    description_ru: row['description_ru'] as string | null,
    brand: row['brand'] as string | null,
    category: {
      id: summary.category_id,
      slug: row['category_slug'] as string,
      name_uz: row['category_name_uz'] as string,
      name_ru: row['category_name_ru'] as string,
      name_en: row['category_name_en'] as string | null,
    },
  };
}
