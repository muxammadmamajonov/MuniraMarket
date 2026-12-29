import type { CategoryNode, Locale } from '@muniramarket/contracts';
import Link from 'next/link';
import { localizedName } from '@/lib/catalog';
import { mosaicSpans, type TileSpan } from '@/lib/mosaic';
import { PHOTO_SIZES, isCutout } from '@/lib/photo';
import { categoryTint } from '@/lib/placeholder';
import { CategoryIcon, categoryIconFor } from './category-icons';
import { ChevronRightIcon } from './icons';
import { ProductImage } from './product-image';
import { FOCUS_RING, PRESS } from './ui-classes';

/** Sections whose pictures load at once: what a phone shows before scrolling. */
const EAGER_SECTIONS = 1;

const COLUMN: Record<TileSpan, string> = {
  2: 'col-span-2',
  3: 'col-span-3',
  4: 'col-span-4',
  6: 'col-span-6',
};
/** A wide tile has the name beside the picture; the others have the picture under it. */
const isWide = (span: TileSpan) => span >= 4;

function Tile({
  category,
  tint,
  span,
  locale,
  priority,
}: {
  category: CategoryNode;
  tint: string;
  span: TileSpan;
  locale: Locale;
  priority: boolean;
}) {
  const name = localizedName(category, locale);
  const photo = category.image_url !== null && category.image_url !== '';
  const cutout = photo && isCutout(category.image_url ?? '');
  return (
    <Link
      href={`/${locale}/c/${encodeURIComponent(category.slug)}`}
      prefetch={false}
      data-testid="catalog-category"
      className={`${tint} group relative flex h-[8.5rem] overflow-hidden rounded-[22px] bg-(--tone-bg) md:h-44 md:rounded-[26px] ${
        isWide(span) ? '' : 'flex-col'
      } ${PRESS} ${FOCUS_RING}`}
    >
      <span
        data-user-text
        className={`relative z-10 line-clamp-3 shrink-0 px-3 pt-2.5 font-semibold tracking-[-0.01em] hyphens-auto text-foreground max-[359px]:px-2.5 max-[359px]:text-[12.5px] md:px-4 md:pt-3.5 ${
          span === 2
            ? 'text-[13px] leading-[1.05rem] md:text-[15px] md:leading-5'
            : 'text-[15px] leading-5 md:text-base md:leading-5'
        } ${isWide(span) ? 'h-fit max-w-[46%] pr-0 max-[359px]:pr-0 md:pr-0' : ''}`}
      >
        {name}
      </span>
      {/* Decorative: the link is named by the text. The picture stands whole in the bottom
          right corner, under the name or, in a wide tile, beside it, so names stay readable in
          every language. */}
      <span
        aria-hidden="true"
        className={
          photo
            ? cutout
              ? `origin-bottom-right transition-transform duration-300 ease-out-strong group-hover:scale-[1.04] motion-reduce:transition-none [&_img]:object-right-bottom ${isWide(span) ? 'absolute inset-y-0 right-0 w-[62%] pt-2' : 'min-h-0 flex-1 pt-0.5'}`
              : 'mt-auto mr-2.5 mb-2.5 ml-auto w-20'
            : 'mt-auto mr-2 mb-2 ml-auto text-(--tone-fg) [&_svg]:size-16 [&_svg]:stroke-[1.3]'
        }
      >
        {photo ? (
          <ProductImage
            src={category.image_url}
            name={name}
            toneKey={category.id}
            sizes={PHOTO_SIZES.scene}
            bare={cutout}
            priority={priority}
            className={cutout ? 'aspect-auto h-full rounded-none' : 'rounded-2xl'}
          />
        ) : (
          <CategoryIcon kind={categoryIconFor(category.slug)} />
        )}
      </span>
    </Link>
  );
}

export interface CatalogSectionsProps {
  categories: CategoryNode[];
  locale: Locale;
  seeAll: string;
}

/**
 * The whole catalog on one page: a section per aisle, its shelves as a mosaic of tiles in the
 * aisle's own colour, each with a picture of what stands on that shelf. An aisle without shelves
 * is one wide tile. From `lg` the sections run in two columns. Plain links and headings: no
 * JavaScript needed, reading order is keyboard order.
 */
export function CatalogSections({ categories, locale, seeAll }: CatalogSectionsProps) {
  return (
    <div className="lg:columns-2 lg:gap-8">
      {categories.map((aisle, index) => {
        const name = localizedName(aisle, locale);
        const href = `/${locale}/c/${encodeURIComponent(aisle.slug)}`;
        const shelves = aisle.children.length > 0 ? aisle.children : [aisle];
        const spans = mosaicSpans(shelves.map((shelf) => localizedName(shelf, locale)));
        const headingId = `aisle-${aisle.slug}`;
        return (
          <section
            key={aisle.id}
            aria-labelledby={headingId}
            data-testid="catalog-section"
            className="break-inside-avoid pb-6 md:pb-9"
          >
            {/* An aisle of one tile: the tile already says its name. */}
            <div
              className={
                aisle.children.length > 0
                  ? 'flex min-h-11 items-center justify-between gap-2'
                  : 'sr-only'
              }
            >
              <h2
                id={headingId}
                data-user-text
                className="min-w-0 text-[21px] leading-6 font-bold tracking-[-0.02em] text-balance md:text-2xl"
              >
                {name}
              </h2>
              {aisle.children.length > 0 ? (
                <Link
                  href={href}
                  prefetch={false}
                  aria-label={`${seeAll}: ${name}`}
                  className={`-mr-2 inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-xl px-2 text-sm font-semibold text-brand-ink ${PRESS} ${FOCUS_RING}`}
                >
                  {seeAll}
                  <ChevronRightIcon aria-hidden="true" width={16} height={16} />
                </Link>
              ) : null}
            </div>
            <ul aria-labelledby={headingId} className="mt-1 grid grid-cols-6 gap-2 md:gap-2.5">
              {shelves.map((shelf, position) => (
                <li key={shelf.id} className={`min-w-0 ${COLUMN[spans[position] ?? 3]}`}>
                  <Tile
                    category={shelf}
                    tint={categoryTint(aisle.slug)}
                    span={spans[position] ?? 3}
                    locale={locale}
                    priority={index < EAGER_SECTIONS}
                  />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
