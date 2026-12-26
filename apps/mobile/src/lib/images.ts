import { API_ORIGIN } from '@/lib/config';
import { resolveImageUrl } from '@/lib/origin';

/** Absolute image URL for an API `image_url`, or null for the placeholder. */
export function imageSource(url: string | null | undefined): string | null {
  return resolveImageUrl(url, API_ORIGIN);
}
