import { SUPPORTED_LOCALES } from '@muniramarket/contracts';
import type { MetadataRoute } from 'next';
import { siteOrigin } from '@/lib/site';

/**
 * The catalog is public; everything that belongs to one visitor, the sign-in landing page, the
 * search results (endless query variations) and the API proxy are not for crawlers. The paths are
 * spelled out per locale: a rule is a prefix and a wildcard also matches slashes, so one in
 * place of the locale would hide every product whose slug starts with "cart" (`/uz/p/cartoon…`).
 */
const PRIVATE_PAGES = ['cart', 'checkout', 'orders', 'profile', 'search', 'auth/'] as const;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        ...SUPPORTED_LOCALES.flatMap((locale) => PRIVATE_PAGES.map((page) => `/${locale}/${page}`)),
      ],
    },
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}
