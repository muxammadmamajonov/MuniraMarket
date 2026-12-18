import { cx } from '@muniramarket/ui';
import type { HTMLAttributes } from 'react';

export interface PageContainerProps extends HTMLAttributes<HTMLDivElement> {
  /** Shop pages (header, home, catalog, search, product): up to 80rem, so a PC shows more goods. */
  wide?: boolean;
}

/** Page-width wrapper for the storefront (wider than the UI package's default `Container`). */
export function PageContainer({ className, wide = false, ...rest }: PageContainerProps) {
  return (
    <div
      className={cx('mx-auto w-full px-4 sm:px-6', wide ? 'max-w-7xl' : 'max-w-5xl', className)}
      {...rest}
    />
  );
}
