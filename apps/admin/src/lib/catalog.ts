import type {
  AdminCategory,
  AdminProduct,
  ProductCreateRequest,
  ProductUnit,
  ProductUpdateRequest,
} from '@muniramarket/contracts';
import { PRODUCT_UNITS } from '@muniramarket/contracts';
import type { Locale } from '@/i18n/locale';
import type { AuditField } from '@/i18n/dictionaries/sections/audit';
import type { FieldKey } from '@/i18n/dictionaries/sections/shared';
import { parseIntegerField } from './numbers';
import { SKU_PATTERN, SLUG_PATTERN } from './slug';

export const MAX_PRICE = 1_000_000_000_000;
export const MAX_STOCK = 1_000_000;
/** Upper bound of `safety_stock`, as the API validates it. */
export const MAX_SAFETY_STOCK = 1_000_000;
export const MAX_SORT = 100_000;

/** The name of a catalog entity in the UI language. */
export function localName(item: { name_uz: string; name_ru: string }, locale: Locale): string {
  return locale === 'ru' ? item.name_ru : item.name_uz;
}

export interface CategoryRow {
  category: AdminCategory;
  depth: number;
}

/**
 * Categories as a depth-first tree (siblings by `sort_order`, then name), for the tree view and for
 * indented select options. Orphans (a parent that is not in the list) are shown as roots, and a
 * cycle can never loop forever.
 */
export function categoryTree(items: readonly AdminCategory[], locale: Locale): CategoryRow[] {
  const ids = new Set(items.map((item) => item.id));
  const children = new Map<string | null, AdminCategory[]>();
  for (const item of items) {
    const parent = item.parent_id !== null && ids.has(item.parent_id) ? item.parent_id : null;
    children.set(parent, [...(children.get(parent) ?? []), item]);
  }
  const byOrder = (a: AdminCategory, b: AdminCategory) =>
    a.sort_order - b.sort_order || localName(a, locale).localeCompare(localName(b, locale), locale);

  const rows: CategoryRow[] = [];
  const seen = new Set<string>();
  const walk = (parent: string | null, depth: number) => {
    for (const category of [...(children.get(parent) ?? [])].sort(byOrder)) {
      if (seen.has(category.id)) continue;
      seen.add(category.id);
      rows.push({ category, depth });
      walk(category.id, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
}

/** Ids of a category and everything below it (a category cannot be moved under one of these). */
export function descendantIds(items: readonly AdminCategory[], rootId: string): Set<string> {
  const result = new Set<string>([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const item of items) {
      if (item.parent_id !== null && result.has(item.parent_id) && !result.has(item.id)) {
        result.add(item.id);
        grew = true;
      }
    }
  }
  return result;
}

/** `"  Fruits"`-style label so a native `<select>` shows the tree. */
export function indentedLabel(name: string, depth: number): string {
  return `${' '.repeat(depth)}${depth > 0 ? '↳ ' : ''}${name}`;
}

/** The storefront's own photos, the one relative form the API accepts (see `validate_image_url`). */
const STOREFRONT_PHOTO_PATH = /^\/(?:products|categories)\/[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/;

/** Mirrors `validate_image_url` of the API (the server stays the authority and never fetches it). */
export function isValidImageUrl(raw: string): boolean {
  if (STOREFRONT_PHOTO_PATH.test(raw)) return true;
  if (raw.length === 0 || raw.length > 2048) return false;
  if (/[\s\u0000-\u001f\u007f]/.test(raw) || !/^[\x20-\x7e]+$/.test(raw)) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '') return false;
  if (url.port !== '' && url.port !== '443') return false;
  const host = url.hostname.replace(/\.$/, '').toLowerCase();
  if (host === '' || host === 'localhost' || /^\[.*\]$/.test(host)) return false;
  const labels = host.split('.');
  if (
    labels.length < 2 ||
    labels.some((label) => !/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  ) {
    return false;
  }
  if (/^\d+$/.test(labels[labels.length - 1] ?? '')) return false;
  return !/\.(local|internal|localhost|lan|home|corp)$/.test(host);
}

// -- Product form ------------------------------------------------------------------------------

export interface ProductFormValues {
  sku: string;
  slug: string;
  name_uz: string;
  name_ru: string;
  name_en: string;
  description_uz: string;
  description_ru: string;
  category_id: string;
  unit: ProductUnit | '';
  /** Grams per step when sold by weight (stock is then grams, ADR 0020); empty: by the piece. */
  weight_step: string;
  price: string;
  old_price: string;
  stock: string;
  /** Units kept for walk-in customers (ADR 0018); empty means 0. */
  safety: string;
  sort_order: string;
  image_url: string;
  is_active: boolean;
}

export type FormProblems = Partial<Record<FieldKey, 'required' | 'invalid'>>;

export function emptyProductForm(): ProductFormValues {
  return {
    sku: '',
    slug: '',
    name_uz: '',
    name_ru: '',
    name_en: '',
    description_uz: '',
    description_ru: '',
    category_id: '',
    unit: 'piece',
    weight_step: '',
    price: '',
    old_price: '',
    stock: '',
    safety: '',
    sort_order: '0',
    image_url: '',
    is_active: true,
  };
}

export function productToForm(product: AdminProduct): ProductFormValues {
  return {
    sku: product.sku,
    slug: product.slug,
    name_uz: product.name_uz,
    name_ru: product.name_ru,
    name_en: product.name_en ?? '',
    description_uz: product.description_uz ?? '',
    description_ru: product.description_ru ?? '',
    category_id: product.category_id,
    unit: product.unit,
    weight_step: product.weight_step_g === null ? '' : String(product.weight_step_g),
    price: String(product.price_uzs),
    old_price: product.old_price_uzs === null ? '' : String(product.old_price_uzs),
    stock: product.stock_quantity === null ? '' : String(product.stock_quantity),
    safety: product.safety_stock === 0 ? '' : String(product.safety_stock),
    sort_order: String(product.sort_order),
    image_url: product.image_url ?? '',
    is_active: product.is_active,
  };
}

/** Steps offered for goods sold by weight, in grams. */
export const WEIGHT_STEPS = [50, 100, 200, 250, 500, 1000] as const;

/**
 * The form after the unit or the weight step changed. Only goods priced per kg can be sold by
 * weight; switching to or from it turns the stock figures from kilograms into grams or back, so the
 * admin sees the same amount of goods in the new measure (the API converts what is not sent). An
 * amount above the limit in grams is converted too and then refused by `validateProductForm`:
 * left alone, 1500 kg would silently become 1500 g.
 */
export function withSale(
  values: ProductFormValues,
  change: Partial<Pick<ProductFormValues, 'unit' | 'weight_step'>>,
): ProductFormValues {
  const next = { ...values, ...change };
  if (next.unit !== 'kg') next.weight_step = '';
  const was = values.weight_step !== '';
  const is = next.weight_step !== '';
  if (was === is) return next;
  const convert = (text: string): string => {
    const amount = parseIntegerField(text, { min: 0, max: is ? MAX_STOCK : MAX_STOCK * 1000 });
    if (typeof amount !== 'number') return text;
    return String(is ? amount * 1000 : Math.floor(amount / 1000));
  };
  return { ...next, stock: convert(next.stock), safety: convert(next.safety) };
}

const singleLine = (value: string) => !/[\n\r\t\u0000-\u001f\u007f-\u009f]/.test(value);

/**
 * Client-side check of the same rules the API enforces; the API's 422 is still mapped per field.
 * `original` is the product being edited: its SKU may come from the till and break the rule for new
 * ones, and the till's own price and stock are not the admin's to correct.
 */
export function validateProductForm(
  values: ProductFormValues,
  original: AdminProduct | null = null,
): FormProblems {
  const problems: FormProblems = {};
  const name = (key: 'name_uz' | 'name_ru') => {
    const text = values[key].trim();
    if (text === '') problems[key] = 'required';
    else if (text.length > 255 || !singleLine(text)) problems[key] = 'invalid';
  };
  name('name_uz');
  name('name_ru');
  const nameEn = values.name_en.trim();
  if (nameEn.length > 255 || !singleLine(nameEn)) problems.name_en = 'invalid';

  if (values.sku.trim() === '') problems.sku = 'required';
  else if (values.sku !== original?.sku && !SKU_PATTERN.test(values.sku.trim()))
    problems.sku = 'invalid';

  if (values.slug.trim() === '') problems.slug = 'required';
  else if (!SLUG_PATTERN.test(values.slug.trim()) || values.slug.trim().length > 128) {
    problems.slug = 'invalid';
  }

  if (values.category_id === '') problems.category_id = 'required';
  if (values.unit === '' || !PRODUCT_UNITS.includes(values.unit)) problems.unit = 'required';

  const price = parseIntegerField(values.price, { min: 0, max: MAX_PRICE });
  if (price === null) problems.price_uzs = 'required';
  else if (price === 'invalid') problems.price_uzs = 'invalid';

  const oldPrice = parseIntegerField(values.old_price, { min: 0, max: MAX_PRICE });
  if (oldPrice === 'invalid') problems.old_price_uzs = 'invalid';
  else if (oldPrice !== null && typeof price === 'number' && oldPrice <= price) {
    problems.old_price_uzs = 'invalid';
  }

  if (parseIntegerField(values.stock, { min: 0, max: MAX_STOCK }) === 'invalid') {
    problems.stock_quantity = 'invalid';
  }
  if (parseIntegerField(values.safety, { min: 0, max: MAX_SAFETY_STOCK }) === 'invalid') {
    problems.safety_stock = 'invalid';
  }
  const sort = parseIntegerField(values.sort_order, { min: -MAX_SORT, max: MAX_SORT });
  if (sort === 'invalid' || sort === null)
    problems.sort_order = sort === null ? 'required' : 'invalid';

  if (values.image_url.trim() !== '' && !isValidImageUrl(values.image_url.trim())) {
    problems.image_url = 'invalid';
  }
  for (const key of ['description_uz', 'description_ru'] as const) {
    if (values[key].length > 5000) problems[key] = 'invalid';
  }
  if (original?.managed_by_pos === true) {
    delete problems.price_uzs;
    delete problems.stock_quantity;
  }
  return problems;
}

const orNull = (text: string): string | null => (text.trim() === '' ? null : text.trim());
const intOrNull = (text: string, min: number, max: number): number | null => {
  const parsed = parseIntegerField(text, { min, max });
  return typeof parsed === 'number' ? parsed : null;
};

/** The body of `POST /admin/products`. Call only after `validateProductForm` found nothing. */
export function buildCreateRequest(values: ProductFormValues): ProductCreateRequest {
  return {
    sku: values.sku.trim(),
    slug: values.slug.trim(),
    name_uz: values.name_uz.trim(),
    name_ru: values.name_ru.trim(),
    name_en: orNull(values.name_en),
    description_uz: orNull(values.description_uz),
    description_ru: orNull(values.description_ru),
    category_id: values.category_id,
    unit: values.unit as ProductUnit,
    weight_step_g: values.weight_step === '' ? null : Number(values.weight_step),
    price_uzs: intOrNull(values.price, 0, MAX_PRICE) ?? 0,
    old_price_uzs: intOrNull(values.old_price, 0, MAX_PRICE),
    stock_quantity: intOrNull(values.stock, 0, MAX_STOCK),
    safety_stock: intOrNull(values.safety, 0, MAX_SAFETY_STOCK) ?? 0,
    is_active: values.is_active,
    sort_order: intOrNull(values.sort_order, -MAX_SORT, MAX_SORT) ?? 0,
    image_url: orNull(values.image_url),
  };
}

/**
 * The body of `PATCH /admin/products/{id}`: only the fields that differ from the loaded product,
 * because the API changes exactly the fields it receives (and an empty body is an error). The till
 * owns the price and stock of a managed product, so those are never sent for one.
 */
export function buildUpdateRequest(
  values: ProductFormValues,
  original: AdminProduct,
): ProductUpdateRequest {
  const next = buildCreateRequest(values);
  const changes: ProductUpdateRequest = {};
  const keys = Object.keys(next) as Array<keyof ProductCreateRequest>;
  for (const key of keys) {
    if (original.managed_by_pos && (key === 'price_uzs' || key === 'stock_quantity')) continue;
    if (key === 'sku' && values.sku === original.sku) continue;
    const current = next[key] as unknown;
    const before = (original as unknown as Record<string, unknown>)[key];
    const normalizedBefore =
      key === 'description_uz' || key === 'description_ru' ? orNull(String(before ?? '')) : before;
    if (current !== normalizedBefore) (changes as Record<string, unknown>)[key] = current;
  }
  return changes;
}

/** The API's name of each form field, to name it in the UI (`dict.audit.fields`). */
const API_FIELD: Record<keyof ProductFormValues, AuditField> = {
  sku: 'sku',
  slug: 'slug',
  name_uz: 'name_uz',
  name_ru: 'name_ru',
  name_en: 'name_en',
  description_uz: 'description_uz',
  description_ru: 'description_ru',
  category_id: 'category_id',
  unit: 'unit',
  weight_step: 'weight_step_g',
  price: 'price_uzs',
  old_price: 'old_price_uzs',
  stock: 'stock_quantity',
  safety: 'safety_stock',
  sort_order: 'sort_order',
  image_url: 'image_url',
  is_active: 'is_active',
};

/**
 * Carries what the admin typed (`mine`, on top of `before`) over to a newer version of the product:
 * their changes stay, everything else takes the new values. `overlapping` names the fields both
 * sides changed to different values; saving would overwrite somebody's work there, so the admin
 * has to look first. Amounts are compared in one measure (pieces or grams).
 */
export function rebaseProductForm(
  mine: ProductFormValues,
  before: AdminProduct,
  fresh: AdminProduct,
): { values: ProductFormValues; overlapping: AuditField[] } {
  const base = productToForm(before);
  const theirs = productToForm(fresh);
  const sale = {
    unit: mine.unit === base.unit ? theirs.unit : mine.unit,
    weight_step: mine.weight_step === base.weight_step ? theirs.weight_step : mine.weight_step,
  };
  const mineNow = withSale(mine, sale);
  const baseNow = withSale(base, sale);
  const theirsNow = withSale(theirs, sale);

  const values: ProductFormValues = { ...theirsNow };
  const overlapping: AuditField[] = [];
  for (const key of Object.keys(API_FIELD) as Array<keyof ProductFormValues>) {
    if (fresh.managed_by_pos && (key === 'price' || key === 'stock')) continue;
    // The measure itself was settled above; the rest is compared after the conversion.
    const measure = key === 'unit' || key === 'weight_step';
    const [m, b, t] = measure
      ? [mine[key], base[key], theirs[key]]
      : [mineNow[key], baseNow[key], theirsNow[key]];
    if (m === b) continue;
    if (!measure) Object.assign(values, { [key]: m });
    if (t !== b && t !== m) overlapping.push(API_FIELD[key]);
  }
  return { values, overlapping };
}
