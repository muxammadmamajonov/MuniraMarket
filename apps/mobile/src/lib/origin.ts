/** Production storefront; the app talks to `<origin>/api/v1/...`. */
export const DEFAULT_API_ORIGIN = 'https://muniramarket.uz';

/**
 * Normalizes a configured origin: trims it, keeps only scheme + host (+ port), and falls back to
 * {@link DEFAULT_API_ORIGIN} for anything that is not an absolute http(s) URL.
 */
export function normalizeOrigin(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_API_ORIGIN;
  const match = /^(https?):\/\/([^/?#\s]+)/i.exec(value.trim());
  if (match === null) return DEFAULT_API_ORIGIN;
  const [, scheme = 'https', host = ''] = match;
  if (host === '' || host.includes('@')) return DEFAULT_API_ORIGIN;
  return `${scheme.toLowerCase()}://${host.toLowerCase()}`;
}

/**
 * Turns an API `image_url` into an absolute URL the image component can load. The API sends
 * either an absolute URL or a path on the storefront (`/products/x.webp`), which is resolved
 * against `origin`. Anything else (blank, `javascript:`, `data:`, ...) is `null`, so the caller
 * shows its placeholder.
 */
export function resolveImageUrl(url: string | null | undefined, origin: string): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (trimmed === '') return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null;
  const base = origin.replace(/\/+$/, '');
  return trimmed.startsWith('/') ? `${base}${trimmed}` : `${base}/${trimmed}`;
}

/** Whether `url` belongs to `origin` (scheme, host and port). */
export function isSameOrigin(url: string, origin: string): boolean {
  const match = /^https?:\/\/[^/?#\s]+/i.exec(url.trim());
  return match !== null && match[0].toLowerCase() === origin.toLowerCase();
}
