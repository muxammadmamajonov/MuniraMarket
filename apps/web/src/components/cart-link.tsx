'use client';

import Link from 'next/link';
import { useI18n } from '@/i18n/context';
import { formatMessage } from '@/i18n/format';
import { useOptionalCart } from '@/lib/cart';
import { BagIcon } from './icons';

const BADGE_MAX = 99;

/** Header cart entry (on the red bar): a bag with the number of units in the server-counted cart. */
export function CartLink({ className }: { className: string }) {
  const { dict, locale } = useI18n();
  const count = useOptionalCart()?.itemCount ?? 0;
  const label =
    count > 0
      ? `${dict.nav.cart}. ${formatMessage(dict.cart.itemCount, { count })}`
      : dict.nav.cart;

  return (
    <Link
      href={`/${locale}/cart`}
      aria-label={label}
      data-testid="header-cart"
      className={className}
    >
      {/* In the row, not laid over it: the badge covers a corner of the bag at most, and the label
          keeps its distance however many digits there are. */}
      <span className="inline-flex items-start">
        <BagIcon />
        {count > 0 ? (
          // Keyed by the count so a change pops once; the first paint (count already set) does not.
          <span
            key={count}
            data-testid="cart-count"
            aria-hidden="true"
            className="mm-pop -mt-0.5 -ml-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-white px-1 text-[11px] leading-none font-bold text-[#a8121b] tabular-nums"
          >
            {count > BADGE_MAX ? `${String(BADGE_MAX)}+` : count}
          </span>
        ) : null}
      </span>
      <span className="max-lg:sr-only">{dict.nav.cart}</span>
    </Link>
  );
}
