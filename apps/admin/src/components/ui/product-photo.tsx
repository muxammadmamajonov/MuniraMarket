'use client';

import { cx } from '@muniramarket/ui';
import { useState } from 'react';
import { isCutout, photoSrc } from '@/lib/photo';

/**
 * A product or category photo on the store's photo tile (`.mm-photo`, shared with the storefront
 * in `@muniramarket/ui/styles/photo.css`): our own photos are transparent cut-outs, shown whole on
 * a warm neutral tile with a soft contact shadow, exactly as customers see them; another file of the
 * image host fills the tile. Anything else (no photo, a pasted external link the admin's CSP will
 * not load, a file that fails) shows a quiet placeholder of the same size, so rows never shift.
 *
 * Decorative by default (`alt=""`): next to a name the photo adds nothing for a screen reader.
 */
export function ProductPhoto({
  src,
  alt = '',
  size = 'thumb',
  className,
}: {
  src: string | null | undefined;
  alt?: string;
  size?: 'thumb' | 'full';
  /** Box classes: width and rounding. Square. */
  className?: string;
}) {
  const url = photoSrc(src, size);
  // Remember which address failed so a different photo gets a fresh attempt.
  const [failed, setFailed] = useState<string | null>(null);
  const show = url !== null && failed !== url;
  const cutout = show && isCutout(url);

  return (
    <span
      data-cutout={cutout ? 'tile' : undefined}
      data-testid="product-photo"
      className={cx(
        'mm-photo relative block aspect-square shrink-0 overflow-hidden rounded-xl',
        className,
      )}
    >
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element -- ready-made sizes, no optimizer
        <img
          src={url}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(url)}
          className={cx(
            'absolute inset-0 size-full',
            cutout ? 'object-contain p-[9%]' : 'object-cover',
          )}
        />
      ) : (
        <span
          data-testid="photo-placeholder"
          {...(alt === '' ? { 'aria-hidden': true } : { role: 'img', 'aria-label': alt })}
          className="absolute inset-0 flex items-center justify-center text-muted-foreground/70"
        >
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-[38%]"
          >
            <path d="M21 8 12 3 3 8v8l9 5 9-5V8Z" />
            <path d="m3 8 9 5 9-5M12 13v8" />
          </svg>
        </span>
      )}
    </span>
  );
}
