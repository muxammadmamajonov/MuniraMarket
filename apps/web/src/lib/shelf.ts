import type { ProductSummary } from '@muniramarket/contracts';

/**
 * Photos of the product itself, stored outside this repository (R2, `img.<domain>/products/`):
 * `yp-<id>` are Open Food Facts packshots matched by barcode, `m-<id>` come from the
 * manufacturer's own site.
 */
const PACKSHOT = /\/products\/(?:yp|m)-[0-9a-f-]+\.webp$/;

/** Our own illustration of a *kind* of product ("a jar of honey"), not of the product itself. */
const OWN_PHOTO = /\/(?:products|categories)\/[a-z0-9-]+\.webp$/;

export function isIllustrative(src: string | null): boolean {
  return src !== null && OWN_PHOTO.test(src) && !PACKSHOT.test(src);
}

/**
 * Chooses what a home-page shelf shows out of one page of a category: products with a photo of
 * their own first, then one product per illustration, then the rest. Without this a shelf of new
 * shampoos is the same drawing twelve times. Order within each group is the API's.
 */
export function pickShelf(products: readonly ProductSummary[], count: number): ProductSummary[] {
  const seen = new Set<string>();
  const ranked = products.map((product, index) => {
    const src = product.image_url ?? '';
    const repeated = seen.has(src);
    seen.add(src);
    const rank = src === '' || repeated ? 2 : isIllustrative(src) ? 1 : 0;
    return { product, index, rank };
  });
  return ranked
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, count)
    .map(({ product }) => product);
}
