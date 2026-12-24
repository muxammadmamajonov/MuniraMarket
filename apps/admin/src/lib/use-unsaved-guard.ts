'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

/** The part of the browser's Navigation API used here; not every browser has it. */
interface TraverseEvent extends Event {
  navigationType: string;
  destination: { key: string };
}
interface NavigationApi extends EventTarget {
  traverseTo: (key: string) => unknown;
}
const navigationApi = (): NavigationApi | undefined =>
  (window as unknown as { navigation?: NavigationApi }).navigation;

/** A way out the person chose while the form had unsaved changes; `go` takes it after all. */
export interface Leaving {
  go: () => void;
  /** The link that was clicked, to give the focus back to. */
  opener: HTMLElement | null;
}

/**
 * Holds back leaving a form with unsaved changes (`dirty`). The caller shows a dialog while
 * `leaving` is set: `leaving.go()` leaves, `stay()` does not.
 *
 * - Closing or reloading the tab: the browser's own question (`beforeunload`).
 * - A link inside the admin: caught before the router sees the click.
 * - The browser's Back button: only where the Navigation API can hold it back (elsewhere it leaves,
 *   as it always did).
 *
 * `release()` switches the guard off for a navigation the form itself starts.
 */
export function useUnsavedGuard(dirty: boolean): {
  leaving: Leaving | null;
  stay: () => void;
  release: () => void;
} {
  const router = useRouter();
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const released = useRef(false);

  const release = useCallback(() => {
    released.current = true;
  }, []);
  const stay = useCallback(() => setLeaving(null), []);

  useEffect(() => {
    if (!dirty) return undefined;
    released.current = false;

    const onUnload = (event: BeforeUnloadEvent) => {
      if (!released.current) event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      if (released.current || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      if ((link.target !== '' && link.target !== '_self') || link.hasAttribute('download')) return;
      const url = new URL(link.href, window.location.href);
      // Another site unloads the page: `beforeunload` asks.
      if (url.origin !== window.location.origin) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaving({
        opener: link,
        go: () => {
          release();
          router.push(`${url.pathname}${url.search}${url.hash}`);
        },
      });
    };
    const onNavigate = (raw: Event) => {
      const event = raw as TraverseEvent;
      if (released.current || event.navigationType !== 'traverse' || !event.cancelable) return;
      event.preventDefault();
      const { key } = event.destination;
      setLeaving({
        opener: null,
        go: () => {
          release();
          navigationApi()?.traverseTo(key);
        },
      });
    };

    const navigation = navigationApi();
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('click', onClick, true);
    navigation?.addEventListener('navigate', onNavigate);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('click', onClick, true);
      navigation?.removeEventListener('navigate', onNavigate);
    };
  }, [dirty, release, router]);

  return { leaving, stay, release };
}
