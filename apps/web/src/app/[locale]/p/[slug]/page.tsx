import { isLocale, type Locale } from '@muniramarket/contracts';
import { Price, formatUZS } from '@muniramarket/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AddToCart } from '@/components/add-to-cart';
import { ChevronRightIcon } from '@/components/icons';
import { PageContainer } from '@/components/page-container';
import { ProductImage } from '@/components/product-image';
import { SiteHeader } from '@/components/site-header';
import { PHOTO_SIZES } from '@/lib/photo';
import { GROUP, ROWS, SECTION_TITLE } from '@/components/ui-classes';
import { getDictionary } from '@/i18n';
import { fetchProduct } from '@/lib/api/server';
import { isIllustrative } from '@/lib/shelf';
import { formatMessage } from '@/i18n/format';
import { pageBody } from '@/lib/page-body';
import { pageTitle, shareCard } from '@/lib/page-metadata';
import { pageAlternates } from '@/lib/site';
import { JsonLd, breadcrumbs, productData } from '@/lib/structured-data';
import {
  localizedDescription,
  localizedName,
  previousPrice,
  stockLabel,
  stockState,
} from '@/lib/catalog';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/p/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  try {
    const product = await fetchProduct(slug);
    if (product === null) return {};
    const dict = getDictionary(locale);
    const name = localizedName(product, locale);
    const title = pageTitle(dict, name);
    const unit = dict.units[product.unit];
    const description =
      localizedDescription(product, locale) ??
      formatMessage(dict.meta.productDescription, {
        name,
        price: `${formatUZS(product.price_uzs, locale)} / ${unit}`,
        category: localizedName(product.category, locale),
      });
    return {
      title,
      description,
      alternates: pageAlternates(locale, `/p/${encodeURIComponent(slug)}`),
      openGraph: shareCard(locale, {
        title,
        description,
        // The product's own photo when it has one (a bare path resolves against `metadataBase`).
        ...(product.image_url === null || product.image_url === ''
          ? {}
          : { image: { url: product.image_url, alt: name } }),
      }),
    };
  } catch {
    // A failing API must not break metadata; the page itself reports the error.
    return {};
  }
}

export default async function ProductPage({ params }: PageProps<'/[locale]/p/[slug]'>) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  return pageBody(() => productBody(locale, slug));
}

async function productBody(locale: Locale, slug: string) {
  const dict = getDictionary(locale);
  const product = await fetchProduct(slug);
  if (product === null) notFound();

  const name = localizedName(product, locale);
  const description = localizedDescription(product, locale);
  const state = stockState(product);
  const oldPrice = previousPrice(product);

  const stockTone =
    state.kind === 'out'
      ? 'bg-surface-muted text-muted-foreground'
      : state.kind === 'low'
        ? 'bg-warning-soft text-warning'
        : 'bg-surface text-foreground';
  const hasBrand = product.brand !== null && product.brand !== '';

  const categoryHref = `/${locale}/c/${encodeURIComponent(product.category.slug)}`;

  return (
    <>
      <JsonLd data={productData(product, locale)} />
      <JsonLd
        data={breadcrumbs(locale, [
          [dict.pageTitles.catalog, '/catalog'],
          [
            localizedName(product.category, locale),
            `/c/${encodeURIComponent(product.category.slug)}`,
          ],
          [name, `/p/${encodeURIComponent(product.slug)}`],
        ])}
      />
      {/* The header carries the name as the page's h1 (cut to fit Telegram's top row); the full
          name stays below the photo as part of the buying block. */}
      <SiteHeader
        locale={locale}
        dict={dict}
        title={name}
        parentHref={categoryHref}
        ownTitle
        wide
      />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        <PageContainer
          wide
          className="grid gap-5 py-4 md:grid-cols-2 md:gap-10 md:py-8 lg:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] lg:gap-14"
        >
          <div className="relative self-start">
            <ProductImage
              src={product.image_url}
              name={name}
              toneKey={product.category_id}
              sizes={PHOTO_SIZES.detail}
              priority
              className="w-full rounded-3xl max-md:aspect-[6/5] md:aspect-square [&[data-cutout]>img]:p-[5%]"
            />
            {/* A drawing of the kind of product must never pass for the product itself. */}
            {isIllustrative(product.image_url) ? (
              <p
                data-testid="illustrative-photo"
                className="absolute bottom-3 left-3 rounded-full bg-surface-muted px-2.5 py-1 text-xs font-medium text-muted-foreground"
              >
                {dict.product.illustrativePhoto}
              </p>
            ) : null}
          </div>

          <div className="flex min-w-0 max-w-xl flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Link
                href={categoryHref}
                aria-label={`${dict.product.category}: ${localizedName(product.category, locale)}`}
                className="inline-flex min-h-8 items-center gap-0.5 self-start rounded-md text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-focus"
              >
                {localizedName(product.category, locale)}
                <ChevronRightIcon aria-hidden="true" width={14} height={14} />
              </Link>
              <p
                data-user-text
                data-testid="product-name"
                className="text-[24px] leading-[30px] font-bold md:text-[30px] md:leading-9 tracking-[-0.02em] text-balance"
              >
                {name}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <p className="flex flex-wrap items-baseline gap-x-2 text-[28px] leading-8 font-bold tracking-[-0.02em]">
                <Price
                  amount={product.price_uzs}
                  {...(oldPrice === null ? {} : { oldAmount: oldPrice })}
                  locale={locale}
                  data-testid="product-price"
                  currentLabel={dict.product.priceCurrentLabel}
                  oldLabel={dict.product.priceOldLabel}
                />
                <span className="text-base font-medium tracking-normal text-muted-foreground">
                  / {dict.units[product.unit]}
                </span>
              </p>
              <p
                data-testid="stock-state"
                data-stock={state.kind}
                className={`inline-flex min-h-8 items-center rounded-full px-3 text-sm font-semibold ${stockTone}`}
              >
                {stockLabel(state, dict, locale)}
              </p>
            </div>

            <AddToCart
              product={{
                id: product.id,
                price_uzs: product.price_uzs,
                in_stock: product.in_stock,
                stock_quantity: product.stock_quantity,
                weight_step_g: product.weight_step_g,
              }}
            />

            <section
              aria-labelledby="details-heading"
              className={`${GROUP} flex flex-col gap-3 p-4`}
            >
              <h2 id="details-heading" className={SECTION_TITLE}>
                {dict.product.about}
              </h2>
              {description !== null ? (
                <p data-user-text className="whitespace-pre-line text-foreground/80">
                  {description}
                </p>
              ) : null}
              <dl className={`${ROWS} flex flex-col text-sm`}>
                <div className="flex justify-between gap-3 py-2.5 first:pt-0">
                  <dt className="text-muted-foreground">{dict.product.sku}</dt>
                  <dd data-testid="product-sku" className="font-medium tabular-nums">
                    {product.sku}
                  </dd>
                </div>
                {hasBrand ? (
                  <div className="flex justify-between gap-3 py-2.5 last:pb-0">
                    <dt className="text-muted-foreground">{dict.product.brand}</dt>
                    <dd data-user-text className="min-w-0 text-right font-medium">
                      {product.brand}
                    </dd>
                  </div>
                ) : null}
              </dl>
            </section>
          </div>
        </PageContainer>
      </main>
    </>
  );
}
