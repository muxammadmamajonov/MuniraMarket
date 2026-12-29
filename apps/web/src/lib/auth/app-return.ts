/** The mobile app's own link (its URL scheme) that finishes a Telegram sign-in. */
export const APP_SIGN_IN_URL = 'muniramarket://auth/telegram';

const STATE = /^[A-Za-z0-9_-]{43}$/;
/** Printable ASCII without spaces: what the Core API accepts as an authorization code. */
const CODE = /^[\x21-\x7e]{1,1024}$/;

/**
 * The app link for what the API's callback put on `/<locale>/auth/app`, or `null` when the page was
 * opened without a sign-in. Only `state` and `code` (or the cancelled status) are passed on, so
 * nothing else in this page's address can reach the app.
 */
export function appSignInUrl(params: Pick<URLSearchParams, 'get'>): string | null {
  const state = params.get('state') ?? '';
  if (!STATE.test(state)) return null;
  const query = new URLSearchParams({ state });
  const code = params.get('code') ?? '';
  if (CODE.test(code)) query.set('code', code);
  else query.set('status', 'cancelled');
  return `${APP_SIGN_IN_URL}?${query.toString()}`;
}
