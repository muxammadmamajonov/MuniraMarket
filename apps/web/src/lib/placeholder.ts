/**
 * Deterministic look for products and categories without a photo. The same key always gives the
 * same tint, so a category reads as one family and nothing shuffles between renders or between
 * server and client.
 */

/** Number of `.mm-tone-N` tints defined in `app/globals.css`. */
export const TONE_COUNT = 8;

/** FNV-1a: tiny, stable across runtimes, spreads similar UUIDs well enough for eight buckets. */
export function toneFor(key: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % TONE_COUNT;
}

/**
 * Category tints (`.mm-tint-*`, globals.css), by slug without the `demo-` prefix: greens for
 * produce, a cool one for dairy, and so on, so the catalog is scanned by colour before it is
 * read. A category an operator adds later gets the neutral one.
 */
const TINTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(meva|sabzavot|yog)/, 'leaf'],
  [/^(non|bakaleya)/, 'wheat'],
  [/^(sut|bolalar|ichimlik|sharbat)/, 'sky'],
  [/^(gosht|konserva)/, 'rose'],
  [/^gazak/, 'amber'],
  [/^uy-rozgor/, 'mint'],
  [/^(uy-gigiyena|choy)/, 'lilac'],
];

export function categoryTint(slug: string): string {
  const key = slug.toLowerCase().replace(/^demo-/, '');
  return `mm-tint-${TINTS.find(([pattern]) => pattern.test(key))?.[1] ?? 'sand'}`;
}
