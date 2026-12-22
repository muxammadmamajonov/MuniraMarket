import type { ProductSummary } from '@muniramarket/contracts';
import Link from 'next/link';
import { ChevronRightIcon, TagIcon } from './icons';
import { ProductTile } from './product-tile';
import { FOCUS_RING, PRESS } from './ui-classes';

export interface ProductShelfProps {
  /** Unique on the page; names the section's heading. */
  id: string;
  title: string;
  href: string;
  seeAll: string;
  products: ProductSummary[];
  /** The deals shelf: a tag before the title and a soft brand-tinted band behind the row. */
  accent?: boolean;
  /** The first shelf of the page: its visible photos load at once. */
  priority?: boolean;
}

/**
 * One category on the home page: its name, a link to all of it, and a dozen of its products. On
 * phones and tablets the row is swiped (the cut-off card shows there is more); from `lg` it is a
 * plain grid row of five or six cards, since a mouse cannot swipe.
 */
export function ProductShelf({
  id,
  title,
  href,
  seeAll,
  products,
  accent,
  priority = false,
}: ProductShelfProps) {
  return (
    <section
      aria-labelledby={id}
      data-testid="product-shelf"
      data-accent={accent === true ? '' : undefined}
      className={
        accent === true
          ? '-mx-4 flex flex-col gap-1.5 bg-brand-soft px-4 py-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-3xl lg:px-5'
          : 'flex flex-col gap-1.5'
      }
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id={id}
          data-user-text
          className={`flex min-w-0 items-center gap-2 text-[20px] leading-6 font-bold tracking-[-0.015em] md:text-2xl${accent === true ? ' text-brand-ink' : ''}`}
        >
          {accent === true ? <TagIcon aria-hidden="true" className="shrink-0" /> : null}
          {title}
        </h2>
        <Link
          href={href}
          prefetch={false}
          aria-label={`${seeAll}: ${title}`}
          className={`-mr-2 inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-xl px-2 text-sm font-semibold text-brand-ink ${PRESS} ${FOCUS_RING}`}
        >
          {seeAll}
          <ChevronRightIcon aria-hidden="true" width={16} height={16} />
        </Link>
      </div>
      <ul
        aria-label={title}
        className="mm-rail -mx-4 flex scroll-px-4 gap-3 px-4 py-1 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0 xl:grid-cols-6"
      >
        {products.map((product, index) => (
          <li
            key={product.id}
            className="flex w-[9.25rem] shrink-0 sm:w-44 lg:w-auto lg:min-w-0 lg:nth-[n+6]:hidden xl:nth-[6]:flex"
          >
            <ProductTile product={product} priority={priority && index < 3} />
          </li>
        ))}
      </ul>
    </section>
  );
}
