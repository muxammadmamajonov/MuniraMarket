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
  name_en: string;
  sort_order: number;
}

/** Categories the sync creates when missing. The other targets are the storefront's own. */
export const SYNC_CATEGORIES = [
  {
    slug: 'konserva-souslar',
    name_uz: 'Konservalar va souslar',
    name_ru: 'Консервы и соусы',
    name_en: 'Canned food and sauces',
    sort_order: 90,
  },
  {
    slug: 'gazaklar',
    name_uz: 'Gazaklar va yong‘oqlar',
    name_ru: 'Снеки и орехи',
    name_en: 'Snacks and nuts',
    sort_order: 91,
  },
  {
    slug: 'bolalar',
    name_uz: 'Bolalar uchun',
    name_ru: 'Детские товары',
    name_en: 'Baby and kids',
    sort_order: 92,
  },
  {
    slug: 'uy-gigiyena',
    name_uz: 'Shaxsiy gigiyena',
    name_ru: 'Личная гигиена',
    name_en: 'Personal care',
    sort_order: 93,
  },
  {
    slug: 'boshqa',
    name_uz: 'Boshqa mahsulotlar',
    name_ru: 'Другие товары',
    name_en: 'Other products',
    sort_order: 99,
  },
] as const satisfies readonly SyncCategory[];

export const FALLBACK_CATEGORY = 'boshqa';

const STOREFRONT_TARGETS = [
  'demo-mevalar-sabzavotlar',
  'demo-non',
  'demo-sut',
  'demo-gosht',
  'demo-bakaleya',
  'demo-yog-ziravor',
  'demo-ichimliklar',
  'demo-choy-shirinlik',
  'demo-uy-rozgor',
] as const;

export type TargetCategory =
  (typeof SYNC_CATEGORIES)[number]['slug'] | (typeof STOREFRONT_TARGETS)[number];

/** The sync finds these categories by slug: renaming one sends its new products to "other". */
export const SYNC_CATEGORY_SLUGS: ReadonlySet<string> = new Set<TargetCategory>([
  ...SYNC_CATEGORIES.map((category) => category.slug),
  ...STOREFRONT_TARGETS,
]);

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

/**
 * A comma-separated word list as one pattern for `latinKey(name)`. Each entry is a regular
 * expression fragment matched at the beginning of a word (lower-case Latin, so Cyrillic and Latin
 * spellings share one entry); `$` in it means "end of word".
 */
export function words(list: string): RegExp {
  const fragments = list
    .split(',')
    .map((fragment) => fragment.trim().replace(/\s+/g, ' '))
    .filter((fragment) => fragment !== '')
    .map((fragment) => fragment.replaceAll('$', '\\b'));
  return new RegExp(`\\b(?:${fragments.join('|')})`);
}

/** Trimmed, single-spaced, without control characters; at most 255 characters. */
export function cleanName(raw: string): string {
  const name = raw.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim();
  return [...name].slice(0, MAX_NAME_LENGTH).join('').trim();
}

const UNITS: ReadonlyArray<readonly [pattern: RegExp, latin: string, cyrillic: string]> = [
  [/^(?:kg|kilo|кг)$/i, 'kg', 'кг'],
  [/^(?:g|gr|г|гр)$/i, 'g', 'г'],
  [/^(?:ml|мл)$/i, 'ml', 'мл'],
  [/^(?:l|л)$/i, 'l', 'л'],
  [/^(?:sht|шт|dona|дона)$/i, 'dona', 'шт'],
];
const MEASURE =
  /(\d+)(?:[.,](\d+))?\s*(kg|kilo|gr|g|ml|l|sht|dona|кг|гр|г|мл|л|шт|дона)(?![\p{L}\p{N}])\.?/giu;

/** Cyrillic letters as Uzbek Latin ("Қўзиқорин" -> "Qo‘ziqorin"); everything else stays. */
export function toLatin(text: string): string {
  return text.replace(/[\u0400-\u04ff]/g, (letter) => {
    const lower = letter.toLowerCase();
    const latin = lower === 'ў' ? 'o‘' : lower === 'ғ' ? 'g‘' : (CYRILLIC[lower] ?? '');
    return letter === lower ? latin : latin.charAt(0).toUpperCase() + latin.slice(1);
  });
}

/**
 * A till name as a customer should read it: no shouting ("SHAKAR" -> "Shakar"; words of up to
 * three letters stay, they are mostly brands: "TUC"), sizes written one way ("0.5 Л" -> "0,5 l")
 * and no bare "KG" at the end, which is the unit, not the name. The Uzbek name is always Latin.
 * Only for new products: names an admin has polished are never touched.
 */
export function displayName(name: string, locale: 'uz' | 'ru'): string {
  const cyrillic = locale === 'ru' && /[\u0400-\u04ff]/.test(name);
  const calm = name.replace(/\p{L}+/gu, (word) =>
    [...word].length > 3 && word === word.toUpperCase()
      ? word.charAt(0) + word.slice(1).toLowerCase()
      : word,
  );
  const sized = calm.replace(MEASURE, asMeasure(cyrillic));
  const tidy = (cyrillic ? sized : toLatin(sized)).replace(/(?<!\d)[\s,.-]+(?:kg|кг)$/iu, '');
  const result = tidy.trim() === '' ? name : tidy.trim();
  return [...(result.charAt(0).toUpperCase() + result.slice(1))].slice(0, MAX_NAME_LENGTH).join('');
}

function asMeasure(cyrillic: boolean) {
  return (_: string, whole: string, part: string | undefined, unit: string): string => {
    const names = UNITS.find(([pattern]) => pattern.test(unit));
    const label = names === undefined ? unit : names[cyrillic ? 2 : 1];
    return `${whole}${part === undefined ? '' : `,${part}`} ${label}`;
  };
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

/** POS stock in whole grams, for goods sold by weight (ADR 0020); same tolerance and ceiling. */
export function wholeGrams(stock: number): number {
  return Math.min(Math.max(Math.floor(stock * 1000 + 1e-3), 0), MAX_STOCK);
}

/**
 * First step for a new product sold by weight: half a kilo for cheap staples (potatoes, onions,
 * rice), 100 g for the dearer goods people buy a little of (nuts, sweets, cheese, sausage).
 */
export function weightStepFor(pricePerKg: number): number {
  return pricePerKg <= 40_000 ? 500 : 100;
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

const RESTRICTED_NAME = words(String.raw`
  pivo$, piva$, beer$, sarbast, baltika, tuborg, karlsberg, carlsberg, heineken, xayneken,
  budweiser, budvayzer, hoegaarden, xugarden, stella artois, efes$, cider$,
  vodk, aroq, araq$, arak$, samogon, nastoyk, alkogoln, alkogolli,
  vino$, wine$, sharob, sharab$, shampansk, vermut, martini, kampari, campari, aperol, prosek,
  konyak, kanyak, cognac, brendi$, brandy$, viski$, whiske?y$, likyor, liker, liqueur,
  tekila, tequila, djin$, gin$, rom$(?! bab), rum$, absent$, jack daniel, jim beam, jagermeister,
  henness, xennes, chivas, beylis, baileys,
  sigaret, sigara$, sigari$, sigarill, cigar, tamaki, tabak$, tabac, tobacco, papiros,
  nasvay, nosvoy, nasvoy, kalyan, chilim, vape$, veyp, iqos, aykos, heets,
  marlboro, malboro, winston, kent$, esse$, parliament, parlament, rothmans, rotmans, camel$,
  dunhill, danxill, pall mall, philip morris, filip morris, bond street`);
const VINEGAR = words('uksus, vinegar, sirka');

/**
 * Whether a name reads like alcohol or tobacco. Most till products carry the catch-all tax code,
 * which says nothing, so this decides whether a new one is shown before an admin has seen it.
 */
export function looksRestricted(name: string): boolean {
  const key = latinKey(name);
  return RESTRICTED_NAME.test(key) && !VINEGAR.test(key);
}
