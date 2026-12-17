/**
 * Pure rules that turn a YesPOS product into a MuniraMarket one: name clean-up, unit, stock,
 * slug and category. No I/O; the writes are in src/repositories/yesposSync.ts.
 *
 * YesPOS data as found on 2026-12-17: 3483 products, 98% of them in the root group, no photos,
 * names typed by cashiers in Russian, Uzbek Cyrillic and Latin. So the category is derived here,
 * first from the MXIK tax code (its digits 2-5 are the HS heading), then from words in the name.
 * It is only a starting point: the sync never overwrites the category an admin chose.
 */

/** The catch-all MXIK code ("other food products"): says nothing about the product. */
export const GENERIC_CLASSCODE = '02106999999000000';
export const MAX_STOCK = 1_000_000;
const MAX_NAME_LENGTH = 255;
const MAX_SLUG_BASE = 80;

export interface SyncCategory {
  slug: string;
  name_uz: string;
  name_ru: string;
  sort_order: number;
}

/** Categories the sync creates when missing. The other targets are the storefront's own. */
export const SYNC_CATEGORIES = [
  {
    slug: 'konserva-souslar',
    name_uz: 'Konservalar va souslar',
    name_ru: 'Консервы и соусы',
    sort_order: 90,
  },
  {
    slug: 'gazaklar',
    name_uz: 'Gazaklar va yong‘oqlar',
    name_ru: 'Снеки и орехи',
    sort_order: 91,
  },
  {
    slug: 'bolalar',
    name_uz: 'Bolalar uchun',
    name_ru: 'Детские товары',
    sort_order: 92,
  },
  {
    slug: 'uy-gigiyena',
    name_uz: 'Shaxsiy gigiyena',
    name_ru: 'Личная гигиена',
    sort_order: 93,
  },
  {
    slug: 'boshqa',
    name_uz: 'Boshqa mahsulotlar',
    name_ru: 'Другие товары',
    sort_order: 99,
  },
] as const satisfies readonly SyncCategory[];

export const FALLBACK_CATEGORY = 'boshqa';

export type TargetCategory =
  | (typeof SYNC_CATEGORIES)[number]['slug']
  | 'demo-mevalar-sabzavotlar'
  | 'demo-non'
  | 'demo-sut'
  | 'demo-gosht'
  | 'demo-bakaleya'
  | 'demo-yog-ziravor'
  | 'demo-ichimliklar'
  | 'demo-choy-shirinlik'
  | 'demo-uy-rozgor';

const CYRILLIC: Readonly<Record<string, string>> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'j',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'x',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sh',
  ъ: '',
  ы: 'i',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
  ў: 'o',
  қ: 'q',
  ғ: 'g',
  ҳ: 'h',
};

/** Lower-case Latin with single spaces between words, so one rule covers every spelling. */
export function latinKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[\u0400-\u04ff]/g, (letter) => CYRILLIC[letter] ?? '')
    .normalize('NFKD')
    .replace(/['’‘ʻʼ`]|\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Trimmed, single-spaced, without control characters; at most 255 characters. */
export function cleanName(raw: string): string {
  const name = raw.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim();
  return [...name].slice(0, MAX_NAME_LENGTH).join('').trim();
}

/** A name a customer can recognise: a bare barcode or number is not one. */
export function isPresentableName(name: string): boolean {
  return /\p{L}{2}/u.test(name);
}

const WEIGHT_WORD = /(?:^|[^\d\s.,-])\s*\b(?:kg|kilo)\b/;
const PACK_SIZE = /\d\s*(?:kg|g|gr|ml|l|sht|dona)\b/;

/**
 * `kg` when the name says "KG" without a number before it ("SHAKAR KG", not "Ariel 3 кг"), or
 * the stock is fractional and the name carries no pack size. Everything else is sold by piece.
 */
export function unitFor(name: string, stock: number): 'kg' | 'piece' {
  const key = latinKey(name);
  if (WEIGHT_WORD.test(key)) return 'kg';
  return !Number.isInteger(stock) && !PACK_SIZE.test(key) ? 'kg' : 'piece';
}

/** Whole sellable units: POS stock can be negative or fractional, ours cannot. */
export function wholeStock(stock: number): number {
  return Math.min(Math.max(Math.floor(stock + 1e-6), 0), MAX_STOCK);
}

/** `adrenaline-rush-0-449-l-yp2`: readable, and unique through the YesPOS id. */
export function slugFor(name: string, yesposId: number): string {
  const base = latinKey(name).replaceAll(' ', '-').slice(0, MAX_SLUG_BASE).replace(/-+$/, '');
  return base === '' ? `yp${String(yesposId)}` : `${base}-yp${String(yesposId)}`;
}

/** HS heading (4 digits) of an MXIK code, or `null` for the catch-all and malformed codes. */
export function hsHeading(classcode: string | null | undefined): string | null {
  if (!classcode || classcode === GENERIC_CLASSCODE) return null;
  return /^0\d{16}$/.test(classcode) ? classcode.slice(1, 5) : null;
}

/** Alcohol (HS 2203-2208) and tobacco (HS 24) are never put online: licence and age checks. */
export function isRestricted(classcode: string | null | undefined): boolean {
  const heading = hsHeading(classcode);
  return heading !== null && (/^220[3-8]$/.test(heading) || heading.startsWith('24'));
}
