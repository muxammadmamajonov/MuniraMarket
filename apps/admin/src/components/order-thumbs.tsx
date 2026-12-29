import type { OrderThumbnail } from '@muniramarket/contracts';
import { cx } from '@muniramarket/ui';
import { ProductPhoto } from './ui/product-photo';

/**
 * Photos of an order's first goods, overlapping, so it is recognisable at a glance. Phones show one:
 * there the width belongs to the order number. Decorative: the row's text names the order.
 */
export function OrderThumbs({
  thumbnails,
  className,
}: {
  thumbnails: readonly OrderThumbnail[];
  className?: string;
}) {
  // Goods with a photo first, so the one on a phone is a photo whenever the order has any.
  const shown = [
    ...thumbnails.filter((thumb) => thumb.image_url !== null),
    ...thumbnails.filter((thumb) => thumb.image_url === null),
  ].slice(0, 3);
  return (
    <span aria-hidden="true" className={cx('flex shrink-0', className)}>
      {(shown.length === 0 ? [null] : shown).map((thumb, index) => (
        <ProductPhoto
          key={`${thumb?.product_id ?? 'none'}-${String(index)}`}
          src={thumb?.image_url ?? null}
          // The overlap is on the later photos: on the first it would eat the gap to the text when
          // the others are hidden.
          className={cx(
            'w-10 rounded-[10px] ring-2 ring-surface',
            index > 0 && '-ml-3 max-sm:hidden',
          )}
        />
      ))}
    </span>
  );
}
