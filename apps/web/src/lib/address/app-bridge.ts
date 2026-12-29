import { parseAddress, type Address } from './address';

/**
 * The mobile app opens the address picker (`/<locale>/app/address`) in a web view. The address to
 * edit arrives as a global the app sets before the page loads, never in the page's address, and
 * the result goes back as one message: a delivery address is personal data and must not end up in
 * a URL or a server log.
 */
export type AppAddressMessage = { type: 'address'; address: Address } | { type: 'close' };

interface AppWindow {
  ReactNativeWebView?: { postMessage?: (message: string) => void };
  __MM_ADDRESS__?: unknown;
}

function appWindow(): AppWindow {
  return typeof window === 'undefined' ? {} : (window as unknown as AppWindow);
}

/** The address the app asked to edit, or `null` for a new one. */
export function initialAppAddress(): Address | null {
  return parseAddress(appWindow().__MM_ADDRESS__);
}

/** Sends `message` to the app; `false` when the page is not inside the app. */
export function postToApp(message: AppAddressMessage): boolean {
  const bridge = appWindow().ReactNativeWebView;
  if (typeof bridge?.postMessage !== 'function') return false;
  bridge.postMessage(JSON.stringify(message));
  return true;
}
