import { toLatin } from './yesposCatalog.ts';

/** Every mark people type for the Uzbek o‘ / g‘ and the tutuq belgisi. */
export const APOSTROPHES = "'`´‘’ʻʼ";
const MAX_WORDS = 8;
/** Letters of `PRODUCT_TEXT` (it is lowercase and has no ё). */
const LETTER = '[a-zа-яўқғҳ]';
/** Signs that separate words. */
const SEPARATORS = ',.;:()"«»%/+&!?*_-';

/** Escape backslash, `%` and `_` so input matches literally under `ESCAPE '\\'`. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

/** `SEPARATORS` as spaces, so that " kart" is the start of a word and " non " a whole one. */
function spaced(word: string): string {
  return [...word].map((char) => (SEPARATORS.includes(char) ? ' ' : char)).join('');
}

/**
 * The words of a query, each with its spellings: as typed and in Latin letters. Lowercase, without
 * apostrophes, ё as е, "1.5l" as "1,5" and "l". Signs around a word are dropped and those inside
 * it stay ("a_b"); a query of signs alone is looked up as it is.
 */
export function searchWords(query: string): string[][] {
  const plain = query
    .toLowerCase()
    .replace(new RegExp(`[${APOSTROPHES}]`, 'g'), '')
    .replace(/(\d)[.,](?=\d)/g, '$1,')
    .replace(new RegExp(`(\\d)(?=(?:${LETTER}|ё))`, 'g'), '$1 ')
    .split(/\s+/)
    .map((word) => word.replace(/^[,.;:()"«»!?]+|[,.;:()"«»!?]+$/g, ''))
    .filter((word) => word !== '');
  const worded = plain.filter((word) => /[\p{L}\p{N}]/u.test(word));
  const marks = new RegExp(`[${APOSTROPHES}]`, 'g');
  return (worded.length > 0 ? worded : plain)
    .slice(0, MAX_WORDS)
    .map((word) => [
      ...new Set([word.replaceAll('ё', 'е'), toLatin(word).replace(marks, '')].filter(Boolean)),
    ]);
}

/** SQL: `columns` (text, may be NULL) as one text to compare with `searchWords`. */
function searchText(columns: readonly string[], letters: string): string {
  const joined = `concat_ws(' ', ${columns.join(', ')})`;
  const plain = `translate(lower(${joined}), ${letters}, 'е')`;
  const decimals = `regexp_replace(${plain}, '([0-9])[.,](?=[0-9])', '\\1,', 'g')`;
  return `regexp_replace(${decimals}, '([0-9])(?=${LETTER})', '\\1 ', 'g')`;
}

export interface ProductSearch {
  /** Comma-separated CTEs. */
  ctes: string;
  /** `JOIN` that keeps the found products of `products p`. */
  join: string;
  /** How well a found product fits (lower is better), for `ORDER BY`. */
  rank: string;
}

/**
 * A product search as SQL. Every word has to be in some name or code, in any order. For each word
 * the products where it starts a word win ("cola" finds "Coca-Cola", not "Chocolate"); when there
 * is none, those where it does with c and k taken for one letter ("kola"), and then those where it
 * is anywhere inside. When no product has all words that way, each may be anywhere inside. `scope`
 * is a condition on `products p`: the products this is decided among.
 *
 * Rank: 0 when every word is a whole word of the name ("non" in "Patir non"), 1 when every word
 * starts one ("kart" in "Kartoshka"), 2 otherwise.
 *
 * `addParam` stores a value and returns its placeholder; `scope` and `codes` are trusted SQL. No
 * index helps here, which is fine for a catalogue of a few thousand rows.
 */
export function productSearch(
  query: string,
  { scope, codes }: { scope: string; codes: readonly string[] },
  addParam: (value: string) => string,
): ProductSearch {
  const words = searchWords(query);
  const join = 'JOIN search_match s ON s.id = p.id';
  if (words.length === 0) {
    return {
      ctes: 'search_match AS (SELECT p.id, 0 AS rank FROM products p WHERE false)',
      join,
      rank: 's.rank',
    };
  }
  const any = (arms: string[]): string => `(${arms.join(' OR ')})`;
  const every = (test: (index: number) => string): string =>
    words.map((_, index) => test(index)).join(' AND ');
  const letters = `${addParam(`ё${APOSTROPHES}`)}::text`;
  const flags = words.flatMap((spellings, index) => {
    const arms = spellings.map((word) => {
      const like = (value: string): string => addParam(`%${escapeLike(value)}%`);
      const exact = like(word);
      const start = ` ${spaced(word)}`;
      const inside = `t.names LIKE ${exact} OR t.codes LIKE ${exact}`;
      // Signs alone start no word.
      if (start.trim() === '') {
        return { inside, name: 'false', code: 'false', whole: 'false', folded: 'false' };
      }
      // The signs inside a word count too: "50%" is not in "50 off".
      const signs = spaced(word) === word ? '' : ` AND t.names LIKE ${exact}`;
      return {
        inside,
        name: `(w.names LIKE ${like(start)}${signs})`,
        code: `w.codes LIKE ${like(start)}`,
        whole: `(w.names LIKE ${like(`${start} `)}${signs})`,
        folded: `translate(w.names, 'c', 'k') LIKE ${like(start.replaceAll('c', 'k'))}`,
      };
    });
    const n = String(index);
    return [
      `${any(arms.flatMap(({ name, code }) => [name, code]))} AS start_${n}`,
      `${any(arms.map(({ folded }) => folded))} AS folded_${n}`,
      `${any(arms.map(({ inside }) => inside))} AS inside_${n}`,
      `${any(arms.map(({ name }) => name))} AS name_${n}`,
      `${any(arms.map(({ whole }) => whole))} AS whole_${n}`,
    ];
  });
  const separators = `'${SEPARATORS}', '${' '.repeat(SEPARATORS.length)}'`;
  const best = (n: number): string =>
    `CASE WHEN bool_or(start_${n}) OVER () THEN start_${n}
          WHEN bool_or(folded_${n}) OVER () THEN folded_${n} ELSE inside_${n} END`;
  const ctes = `search_text AS MATERIALIZED (
      SELECT p.id, ${searchText(['p.name_uz', 'p.name_ru', 'p.name_en'], letters)} AS names,
             ${searchText(codes, letters)} AS codes
        FROM products p WHERE ${scope}
    ), search_word AS MATERIALIZED (
      SELECT t.id, ${flags.join(', ')}
        FROM search_text t
       CROSS JOIN LATERAL (
         SELECT ' ' || translate(t.names, ${separators}) || ' ' AS names,
                ' ' || translate(t.codes, ${separators}) || ' ' AS codes
         OFFSET 0
       ) w
    ), search_fit AS (
      SELECT id, ${every((n) => `(${best(n)})`)} AS close,
             ${every((n) => `(folded_${n} OR inside_${n})`)} AS loose,
             CASE WHEN ${every((n) => `whole_${n}`)} THEN 0
                  WHEN ${every((n) => `name_${n}`)} THEN 1 ELSE 2 END AS rank
        FROM search_word
    ), search_match AS (
      SELECT id, rank
        FROM (SELECT id, rank, close, loose, bool_or(close) OVER () AS any_close FROM search_fit) f
       WHERE CASE WHEN any_close THEN close ELSE loose END
    )`;
  return { ctes, join, rank: 's.rank' };
}
