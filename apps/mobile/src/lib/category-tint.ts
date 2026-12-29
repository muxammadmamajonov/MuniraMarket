/** Tile colours of the catalog, one per aisle: the website's (`.mm-tint-*` in its globals.css). */
export const TINTS = {
  leaf: { light: '#dcf3d3', dark: '#1f2b1a' },
  wheat: { light: '#fdebc6', dark: '#2e2615' },
  sky: { light: '#d8ebfc', dark: '#182733' },
  rose: { light: '#fde0e3', dark: '#331b1b' },
  amber: { light: '#ffe1bf', dark: '#332412' },
  mint: { light: '#cff1e5', dark: '#162b26' },
  lilac: { light: '#e8e0fc', dark: '#251f35' },
  sand: { light: '#efeae0', dark: '#262420' },
} as const;

export type Tint = keyof typeof TINTS;

const RULES: readonly (readonly [RegExp, Tint])[] = [
  [/^(meva|sabzavot|yog)/, 'leaf'],
  [/^(non|bakaleya)/, 'wheat'],
  [/^(sut|bolalar|ichimlik|sharbat)/, 'sky'],
  [/^(gosht|konserva)/, 'rose'],
  [/^gazak/, 'amber'],
  [/^uy-rozgor/, 'mint'],
  [/^(uy-gigiyena|choy)/, 'lilac'],
];

/** By the aisle's slug; one that staff add later gets the neutral tint. */
export function categoryTint(slug: string): Tint {
  const key = slug.toLowerCase().replace(/^demo-/, '');
  return RULES.find(([pattern]) => pattern.test(key))?.[1] ?? 'sand';
}
