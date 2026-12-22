import { toLatin } from './yesposCatalog.ts';

/** Every mark people type for the Uzbek o‘ / g‘ and the tutuq belgisi. */
export const APOSTROPHES = "'`´‘’ʻʼ";
const MAX_WORDS = 8;

/** Escape backslash, `%` and `_` so input matches literally under `ESCAPE '\\'`. */
export function escapeLike(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

/**
 * A product search as SQL: every word has to appear in some name or code, in any order
 * ("nutella pechenye" finds "Pechenye Nutella"). The Uzbek name is compared without apostrophes
 * ("gosht" finds "Go‘sht") and also with the word in Latin letters ("гўшт"). `addParam` stores a
 * value and returns its placeholder; `columns` are trusted column names. That comparison cannot
 * use the trigram index, which is fine for a catalogue of a few thousand rows.
 */
export function searchCondition(
  query: string,
  columns: readonly string[],
  addParam: (value: string) => string,
): string {
  const words = query.split(/\s+/).filter((word) => word !== '');
  const marks = new RegExp(`[${APOSTROPHES}]`, 'g');
  const like = (column: string, word: string) =>
    `${column} ILIKE ${addParam(`%${escapeLike(word)}%`)} ESCAPE '\\'`;
  // Added only once a word uses it: Postgres cannot type a parameter no statement refers to.
  let apostrophes: string | undefined;
  return words
    .slice(0, MAX_WORDS)
    .map((word) => {
      const latin = toLatin(word).replace(marks, '');
      const arms = columns.map((column) => like(column, word));
      if (latin !== '') {
        apostrophes ??= addParam(APOSTROPHES);
        arms.push(like(`translate(p.name_uz, ${apostrophes}, '')`, latin));
      }
      return `(${arms.join(' OR ')})`;
    })
    .join(' AND ');
}

const PUNCTUATION = '[[:space:],.;:()"«»%/+&!?*_-]+';

/**
 * How well a found product fits the words, as SQL to sort by (lower is better): 0 when every word
 * is a whole word of the name ("non" in "Patir non"), 1 when every word starts one ("kart" in
 * "Kartoshka"), 2 when it is only somewhere inside ("non" in "Danone"). Names are compared like
 * `searchCondition` does: any language, apostrophes ignored, Cyrillic input also as Latin.
 */
export function searchRank(query: string, addParam: (value: string) => string): string {
  const marks = new RegExp(`[${APOSTROPHES}]`, 'g');
  // Letters, digits and apostrophes only, so no word can carry a LIKE wildcard.
  const words = query
    .toLowerCase()
    .replace(marks, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '')
    .slice(0, MAX_WORDS);
  if (words.length === 0) return '0';
  const names =
    `' ' || translate(p.name_uz, ${addParam(APOSTROPHES)}, '') || ' ' || p.name_ru || ' ' || ` +
    `COALESCE(p.name_en, '') || ' '`;
  const text = `regexp_replace(lower(${names}), '${PUNCTUATION}', ' ', 'g')`;
  const every = (end: string): string =>
    words
      .map((word) => {
        const spellings = [...new Set([word, toLatin(word).replace(marks, '')])];
        const arms = spellings.map((spelling) => `${text} LIKE ${addParam(`% ${spelling}${end}`)}`);
        return `(${arms.join(' OR ')})`;
      })
      .join(' AND ');
  return `CASE WHEN ${every(' %')} THEN 0 WHEN ${every('%')} THEN 1 ELSE 2 END`;
}
