/**
 * The catalog's mosaic: how wide each tile of a section is, in sixths of the row. Rows hold two or
 * three tiles in turn, so a section never ends in a lone tile and never reads as a plain grid:
 *
 *   [ 4      ][ 2 ]      the first pair (the longer name gets the wide tile)
 *   [ 2 ][ 2 ][ 2 ]
 *   [ 3    ][ 3   ]      further pairs are halves
 *
 * The website draws the same mosaic (`apps/web/src/lib/mosaic.ts`).
 */
export type TileSpan = 2 | 3 | 4 | 6;

/** Tiles per row: 2, 3, 2, 3, ... and never one left over (a section of one is a full row). */
export function mosaicRows(count: number): number[] {
  const rows: number[] = [];
  let left = count;
  let next = 2;
  while (left > 0) {
    let size = Math.min(next, left);
    if (left - size === 1) size = size === 2 ? 3 : 2;
    rows.push(size);
    left -= size;
    next = size === 2 ? 3 : 2;
  }
  return rows;
}

export function mosaicSpans(names: readonly string[]): TileSpan[] {
  const spans: TileSpan[] = [];
  let pairs = 0;
  for (const size of mosaicRows(names.length)) {
    if (size === 1) spans.push(6);
    else if (size === 3) spans.push(2, 2, 2);
    else {
      const [first = '', second = ''] = names.slice(spans.length);
      if (pairs % 2 === 1) spans.push(3, 3);
      else if (second.length > first.length) spans.push(2, 4);
      else spans.push(4, 2);
      pairs += 1;
    }
  }
  return spans;
}

/** Width of a tile of `span` sixths in a row of `width`, `gap` between tiles; a row always fits. */
export function spanWidth(span: TileSpan, width: number, gap: number): number {
  return Math.floor(((width + gap) * span) / 6 - gap);
}
