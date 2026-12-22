'use client';

import { useEffect, useRef } from 'react';

/** Never refetch more often than this because of focus/visibility events. */
const MIN_GAP_MS = 10_000;
/** Background poll while the page is visible, so a tab left open still shows the next order. */
export const POLL_MS = 120_000;
/**
 * The background poll stops after this long without pointer, key or touch input. Every poll is a
 * few Postgres transactions, and Neon suspends compute only after 5 idle minutes: an admin tab
 * left open overnight on a counter PC would otherwise keep the database awake (and billed) 24/7.
 * New orders still reach staff instantly through the Telegram staff alert; any input, focus or
 * return to the tab refreshes and restarts the poll.
 */
export const IDLE_STOP_MS = 15 * 60_000;
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'touchstart'] as const;

/**
 * Calls `refresh` when the operator returns to the tab (visibility or window focus) and every
 * 2 min while the tab is visible and was used in the last 15 min. Never while hidden, and never
 * twice within 10 s, so a focus and a visibility event firing together cost one request.
 * `refresh` should reload silently.
 */
export function useRefreshOnReturn(refresh: () => void, enabled = true): void {
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  }, [refresh]);

  useEffect(() => {
    if (!enabled) return;
    let last = Date.now();
    let lastActivity = last;
    const run = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - last < MIN_GAP_MS) return;
      last = now;
      latest.current();
    };
    const onReturn = () => {
      lastActivity = Date.now();
      run();
    };
    const onActivity = () => {
      const idleBefore = Date.now() - lastActivity >= IDLE_STOP_MS;
      lastActivity = Date.now();
      // Coming back to a tab that stopped polling: show fresh data right away.
      if (idleBefore) run();
    };
    const poll = () => {
      if (Date.now() - lastActivity >= IDLE_STOP_MS) return;
      run();
    };
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    for (const type of ACTIVITY_EVENTS) {
      window.addEventListener(type, onActivity, { passive: true });
    }
    const timer = window.setInterval(poll, POLL_MS);
    return () => {
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
      for (const type of ACTIVITY_EVENTS) window.removeEventListener(type, onActivity);
      window.clearInterval(timer);
    };
  }, [enabled]);
}
