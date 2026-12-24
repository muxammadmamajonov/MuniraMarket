'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef } from 'react';

/** `query` with `patch` applied: `null`/empty removes a param, and the page starts over. */
function patched(query: string, patch: Record<string, string | null>): string {
  const next = new URLSearchParams(query);
  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
  }
  if (!('page' in patch)) next.delete('page');
  return next.toString();
}

/**
 * Filters and page of a list live in the URL, so they survive reload and the back button.
 * `replace` changes some params (a `null`/empty value removes one) and, unless it sets `page`
 * itself, goes back to the first page. `hrefWith` builds the link of a chip or pager.
 */
export function useUrlParams() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  const current = params.toString();

  // The query as last asked for. The URL (and `params`) follows a moment later, and a second change
  // in between must add to the first, not undo it.
  const asked = useRef(current);
  useEffect(() => {
    asked.current = current;
  }, [current]);

  const href = useCallback(
    (query: string): string => (query === '' ? pathname : `${pathname}?${query}`),
    [pathname],
  );

  const hrefWith = useCallback(
    (patch: Record<string, string | null>): string => href(patched(current, patch)),
    [current, href],
  );

  const replace = useCallback(
    (patch: Record<string, string | null>) => {
      asked.current = patched(asked.current, patch);
      router.replace(href(asked.current), { scroll: false });
    },
    [router, href],
  );

  return { params, pathname, replace, hrefWith };
}
