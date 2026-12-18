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
