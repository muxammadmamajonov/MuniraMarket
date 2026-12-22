import type { Locale, ProductDetail } from '@muniramarket/contracts';
import { localizedDescription, localizedName } from './catalog';
import { isIllustrative } from './shelf';
import { localePath, siteOrigin } from './site';

/** schema.org data for search engines (price, stock and the path shown under a result). */
export type StructuredData = Readonly<Record<string, unknown>>;

/** `[name, locale-less path]`, from the catalog down; the page itself is the last one. */
export function breadcrumbs(
  locale: Locale,
  trail: ReadonlyArray<readonly [name: string, path: string]>,
): StructuredData {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map(([name, path], index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name,
      item: `${siteOrigin()}${localePath(locale, path)}`,
    })),
  };
}

export function productData(product: ProductDetail, locale: Locale): StructuredData {
  const url = `${siteOrigin()}${localePath(locale, `/p/${encodeURIComponent(product.slug)}`)}`;
  const description = localizedDescription(product, locale);
  // A drawing of the kind of product is not a picture of this product.
  const photo =
    product.image_url === null || product.image_url === '' || isIllustrative(product.image_url)
      ? null
      : new URL(product.image_url, siteOrigin()).href;
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: localizedName(product, locale),
    sku: product.sku,
    url,
    ...(photo === null ? {} : { image: photo }),
    ...(description === null ? {} : { description }),
    ...(product.brand === null || product.brand === ''
      ? {}
      : { brand: { '@type': 'Brand', name: product.brand } }),
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'UZS',
      price: product.price_uzs,
      availability: `https://schema.org/${product.in_stock ? 'InStock' : 'OutOfStock'}`,
      // Goods sold by weight are priced per kilogram.
      ...(product.weight_step_g === null
        ? {}
        : {
            priceSpecification: {
              '@type': 'UnitPriceSpecification',
              price: product.price_uzs,
              priceCurrency: 'UZS',
              referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'KGM' },
            },
          }),
    },
  };
}

/** `<` is escaped, so a product name can never close the element. Data, not a script: no nonce. */
export function JsonLd({ data }: { data: StructuredData }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replaceAll('<', '\\u003c') }}
    />
  );
}
