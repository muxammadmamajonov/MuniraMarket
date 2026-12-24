'use client';

import { useEffect, useEffectEvent, useRef, useSyncExternalStore } from 'react';
import { apiPath } from './api/errors';

/**
 * Tracks whether the app looks offline: either the browser says so (`navigator.onLine`) or the
 * last API request failed without an HTTP response. `apiFetch` reports each request's outcome.
 *
 * A failed request with `navigator.onLine` still true (weak signal, a captive portal) is followed
 * by no `online` event, and a page that only shows server-rendered goods sends no request of its
 * own. So while a failure stands and somebody is watching, the API is asked again by itself.
 */

/** How often to ask whether the server can be reached again. */
export const NETWORK_PROBE_MS = 10_000;

let requestFailed = false;
const listeners = new Set<() => void>();
let probeTimer: ReturnType<typeof setInterval> | undefined;

function probe(): void {
  if (!navigator.onLine || document.hidden) return;
  // The liveness route: no cookie, no database. Any HTTP answer means the server was reached.
  fetch(apiPath('/health'), { cache: 'no-store', credentials: 'omit' }).then(
    reportNetworkSuccess,
    () => undefined,
  );
}

function updateProbe(): void {
  if (requestFailed && listeners.size > 0) {
    probeTimer ??= setInterval(probe, NETWORK_PROBE_MS);
  } else {
    clearInterval(probeTimer);
    probeTimer = undefined;
  }
}

function emit(): void {
  updateProbe();
  for (const listener of listeners) listener();
}

export function reportNetworkFailure(): void {
  if (requestFailed) return;
  requestFailed = true;
  emit();
}

export function reportNetworkSuccess(): void {
  if (!requestFailed) return;
  requestFailed = false;
  emit();
}

/** Test helper: forget any recorded failure. */
export function resetNetworkStatus(): void {
  requestFailed = false;
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  updateProbe();
  const onOnline = () => {
    // Connectivity is back: give the app a clean slate instead of waiting for the next request.
    requestFailed = false;
    updateProbe();
    listener();
  };
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', listener);
  return () => {
    listeners.delete(listener);
    updateProbe();
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', listener);
  };
}

function getSnapshot(): boolean {
  return requestFailed || !navigator.onLine;
}

function getServerSnapshot(): boolean {
  return false;
}

/** True while the browser is offline or the last API request could not reach the server. */
export function useIsOffline(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** Runs `callback` each time the connection comes back after `useIsOffline` had been true. */
export function useOnReconnect(callback: () => void): void {
  const offline = useIsOffline();
  const wasOffline = useRef(false);
  const onReconnect = useEffectEvent(callback);
  useEffect(() => {
    if (wasOffline.current && !offline) onReconnect();
    wasOffline.current = offline;
  }, [offline]);
}
