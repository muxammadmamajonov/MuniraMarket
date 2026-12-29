/**
 * Column maths for the picture grids. Everything takes the system font scale into account, so the
 * grid drops a column instead of cutting prices and names when the shopper uses large text.
 */

/**
 * How many equal columns fit: each tile is at least `minTile` wide at the default text size, and
 * proportionally wider with larger text.
 */
export function fitColumns({
  width,
  padding,
  gap,
  minTile,
  fontScale,
  min,
  max,
}: {
  width: number;
  padding: number;
  gap: number;
  minTile: number;
  fontScale: number;
  min: number;
  max: number;
}): number {
  const tile = minTile * Math.max(1, fontScale);
  const fits = Math.floor((width - padding * 2 + gap) / (tile + gap));
  return Math.max(min, Math.min(max, fits));
}

/** Width of one of `columns` equal tiles. */
export function tileWidth(width: number, padding: number, gap: number, columns: number): number {
  return Math.floor((width - padding * 2 - gap * (columns - 1)) / columns);
}
