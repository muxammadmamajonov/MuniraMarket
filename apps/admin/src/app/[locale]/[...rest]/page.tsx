import { notFound } from 'next/navigation';

/**
 * Catch-all so an unknown URL under a locale renders `[locale]/not-found.tsx` inside the locale
 * layout: localized, answered with 404, and rendered per request, so its scripts carry the CSP nonce
 * (Next's own default 404 is a static English page without one).
 */
export default function UnknownPage(): never {
  notFound();
}
