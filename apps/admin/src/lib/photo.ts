import { PHOTO_ORIGIN } from './config';

/**
 * The store's own photos in the back office. There are two kinds:
 *
 * - Drawings: static files of the storefront, `/products/<name>.webp` and `/categories/<name>.webp`
 *   (see `services/api/app/ops/demo_images.py`); `image_url` holds the bare path or the same path
 *   on the storefront origin. The admin serves the very same files itself
 *   (`apps/admin/public/{products,categories}` link to the storefront's folders).
 * - Photos of the products themselves on the image host (`PHOTO_ORIGIN`), loaded from their URL.
 *
 * Both are transparent cut-outs of 800px with a 400px `<name>-400.webp` next to them. Other files of
 * the image host (an upload, `products/<uuid>/<sha>.<ext>`) have one size.
 *
 * Any other URL (an admin-pasted https link) is never loaded here: the CSP (`csp.ts`) would block
 * it and report a violation. Those show the placeholder; the storefront still shows them.
 */
const CUTOUT = /^(https:\/\/[a-z0-9.-]+)?(\/(?:products|categories)\/[a-z0-9-]+\.webp)$/;

/** Whether the photo is one of our cut-outs, shown whole on the photo tile. */
export function isCutout(src: string): boolean {
  return CUTOUT.test(src);
}

/**
 * The address to load a photo from, or `null` when this panel must not load it. `thumb` is the
 * 400px file (lists, order lines), `full` the 800px one (the product form preview).
 */
export function photoSrc(
  src: string | null | undefined,
  size: 'thumb' | 'full' = 'thumb',
): string | null {
  if (typeof src !== 'string') return null;
  const url = src.trim();
  const [, origin, path] = CUTOUT.exec(url) ?? [];
  if (path === undefined) return url.startsWith(`${PHOTO_ORIGIN}/`) ? url : null;
  const file =
    size === 'full' || path.endsWith('-400.webp') ? path : path.replace(/\.webp$/, '-400.webp');
  return origin === PHOTO_ORIGIN ? `${PHOTO_ORIGIN}${file}` : file;
}
