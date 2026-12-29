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
  /** The catalog page, where the tiles are the content: two wide columns on phones. */
  large?: boolean;
}

/**
 * The shop's aisles as tinted tiles: the name at the top left, the aisle's picture rising from
 * the bottom right corner, one hue per aisle (`categoryTint`). Three columns on phones (two when
 * `large`), up to seven on a PC. Names take up to three lines and long single words break, so a staff-entered name never
 * widens the page. Plain links: no JavaScript needed, keyboard order is reading order.
 */
export function CategoryTiles({
  categories,
  locale,
  label,
  phoneLimit,
  all,
  large = false,
}: CategoryTilesProps) {
  const limited = phoneLimit !== undefined && categories.length > phoneLimit;
  return (
    <nav aria-label={label}>
      <ul
        className={`grid ${large ? 'grid-cols-2 gap-2.5 sm:grid-cols-3' : 'grid-cols-3 gap-2'} md:grid-cols-4 md:gap-3 lg:grid-cols-5 ${large ? 'xl:grid-cols-5' : 'xl:grid-cols-7'}`}
      >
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
                className={`${categoryTint(category.slug)} group relative flex flex-col overflow-hidden rounded-[20px] bg-(--tone-bg) md:rounded-3xl md:p-3.5 ${large ? 'aspect-[1/0.94] p-3.5 sm:aspect-[4/3]' : 'aspect-[1/1.12] p-2.5'} ${PRESS} ${FOCUS_RING}`}
              >
                <span
                  data-user-text
                  className={`relative z-10 line-clamp-3 font-semibold text-foreground md:text-base md:leading-5 ${large ? 'text-[15px] leading-5' : 'text-[13px] leading-4'}`}
                >
                  {name}
                </span>
                {/* Decorative: the link is already named by the text above. */}
                <span
                  aria-hidden="true"
                  className={`absolute ${
                    photo
                      ? cutout
                        ? `-right-1 -bottom-1 ${large ? 'w-[70%] sm:w-[62%]' : 'w-[68%]'}`
                        : 'right-2 bottom-2 w-1/2'
                      : 'right-1 bottom-1 text-(--tone-fg) [&_svg]:size-16 [&_svg]:stroke-[1.3]'
                  }`}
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
                      className={cutout ? 'rounded-none' : 'rounded-2xl'}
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
              className={`flex aspect-[1/1.12] flex-col justify-between rounded-[20px] bg-surface p-2.5 text-brand-ink ${PRESS} ${FOCUS_RING}`}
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
