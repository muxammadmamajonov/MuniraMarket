import type { CategoryNode, Locale } from '@muniramarket/contracts';
import Link from 'next/link';
import { localizedName } from '@/lib/catalog';
import { PHOTO_SIZES, isCutout } from '@/lib/photo';
import { categoryTint } from '@/lib/placeholder';
import { CategoryIcon, categoryIconFor } from './category-icons';
import { GridIcon } from './icons';
import { ProductImage } from './product-image';
import { FOCUS_RING, PRESS } from './ui-classes';

/** The tiles a phone shows without scrolling. */
const EAGER_TILES = 8;

export interface CategoryTilesProps {
  categories: CategoryNode[];
  locale: Locale;
  label: string;
  /**
   * The home page: at most this many tiles on a phone, with a last one leading to the whole
   * catalog. From `md` every category is shown and that tile goes away.
   */
  phoneLimit?: number;
  all?: { href: string; label: string };
}

/**
 * The shop's aisles as tinted tiles: the name at the top left, the aisle's picture along
 * the bottom, one hue per aisle (`categoryTint`). Three columns on phones, up to seven on a PC. Names take up to three lines and long single words break, so a staff-entered name never
 * widens the page. Plain links: no JavaScript needed, keyboard order is reading order.
 */
export function CategoryTiles({ categories, locale, label, phoneLimit, all }: CategoryTilesProps) {
  const limited = phoneLimit !== undefined && categories.length > phoneLimit;
  return (
    <nav aria-label={label}>
      <ul className="grid grid-cols-3 gap-2 md:grid-cols-4 md:gap-3 lg:grid-cols-5 xl:grid-cols-7">
        {categories.map((category, index) => {
          const name = localizedName(category, locale);
          const photo = category.image_url !== null && category.image_url !== '';
          const cutout = photo && isCutout(category.image_url ?? '');
          return (
            <li
              key={category.id}
              className={`min-w-0 ${limited && index >= phoneLimit ? 'max-md:hidden' : ''}`}
            >
              <Link
                href={`/${locale}/c/${encodeURIComponent(category.slug)}`}
                prefetch={false}
                data-testid="catalog-category"
                className={`${categoryTint(category.slug)} group relative flex flex-col overflow-hidden aspect-[1/1.16] rounded-[22px] bg-(--tone-bg) md:rounded-3xl ${PRESS} ${FOCUS_RING}`}
              >
                <span
                  data-user-text
                  className="relative z-10 line-clamp-3 shrink-0 px-2.5 pt-2.5 text-[13px] leading-4 font-semibold tracking-[-0.01em] hyphens-auto text-foreground md:px-3.5 md:pt-3.5 md:text-base md:leading-5"
                >
                  {name}
                </span>
                {/* Decorative: the link is already named by the text above. */}
                <span
                  aria-hidden="true"
                  className={
                    photo
                      ? cutout
                        ? 'min-h-0 flex-1 pt-0.5 [&_img]:object-right-bottom'
                        : 'absolute right-2 bottom-2 w-1/2'
                      : 'absolute right-1 bottom-1 text-(--tone-fg) [&_svg]:size-16 [&_svg]:stroke-[1.3]'
                  }
                >
                  {photo ? (
                    <ProductImage
                      src={category.image_url}
                      name={name}
                      toneKey={category.id}
                      sizes={PHOTO_SIZES.category}
                      bare={cutout}
                      // On screen from the start, on a phone too.
                      priority={index < EAGER_TILES}
                      className={cutout ? 'aspect-auto h-full rounded-none' : 'rounded-2xl'}
                    />
                  ) : (
                    <CategoryIcon kind={categoryIconFor(category.slug)} />
                  )}
                </span>
              </Link>
            </li>
          );
        })}
        {limited && all !== undefined ? (
          <li className="min-w-0 md:hidden">
            <Link
              href={all.href}
              aria-label={`${all.label}: ${label}`}
              data-testid="catalog-all"
              className={`flex aspect-[1/1.16] flex-col justify-between rounded-[22px] bg-surface p-2.5 text-brand-ink ${PRESS} ${FOCUS_RING}`}
            >
              <span className="text-[13px] leading-4 font-semibold">{all.label}</span>
              <GridIcon width={34} height={34} className="self-end" />
            </Link>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
