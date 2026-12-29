/**
 * Telegram sign-in (ADR 0014, "Mobile app"): Telegram and then the storefront page
 * `/<locale>/auth/app` run in the system browser, which finally opens this link with the `state`
 * of the login and a one-time `code`.
 */
export const SIGN_IN_LINK = 'muniramarket://auth/telegram';

/** Longer than Telegram's code lives, so a late return is refused here already. */
export const SIGN_IN_MAX_AGE_MS = 10 * 60_000;

const STATE = /^[A-Za-z0-9_-]{43}$/;
const CODE = /^[\x21-\x7e]{1,1024}$/;

/** What must survive if the system closes the app while the browser is open. */
export interface PendingSignIn {
  state: string;
  createdAt: number;
}

function queryOf(url: string): URLSearchParams {
  const start = url.indexOf('?');
  return new URLSearchParams(start === -1 ? '' : url.slice(start + 1).split('#')[0]);
}

/** The `state` inside Telegram's authorization address, or `null` when it is not usable. */
export function stateOf(authorizationUrl: string): string | null {
  if (!/^https?:\/\//.test(authorizationUrl)) return null;
  const state = queryOf(authorizationUrl).get('state') ?? '';
  return STATE.test(state) ? state : null;
}

export type SignInReturn = { state: string; code: string } | 'cancelled' | null;

/**
 * Reads the link the browser came back with. `null`: not an answer to the login this app started
 * (another state, too old, malformed); it is ignored, so a link somebody sends cannot sign this
 * phone in to their account.
 */
export function parseSignInReturn(
  url: string,
  pending: PendingSignIn | null,
  now: number = Date.now(),
): SignInReturn {
  if (pending === null || !isSignInLink(url)) return null;
  const age = now - pending.createdAt;
  if (age < 0 || age > SIGN_IN_MAX_AGE_MS) return null;
  const query = queryOf(url);
  if (query.get('state') !== pending.state) return null;
  const code = query.get('code') ?? '';
  return CODE.test(code) ? { state: pending.state, code } : 'cancelled';
}

export function isSignInLink(url: string): boolean {
  return url === SIGN_IN_LINK || url.startsWith(`${SIGN_IN_LINK}?`);
}

export function parsePendingSignIn(raw: string | null): PendingSignIn | null {
  if (raw === null) return null;
  try {
    const value = JSON.parse(raw) as Partial<PendingSignIn> | null;
    return typeof value?.state === 'string' &&
      STATE.test(value.state) &&
      typeof value.createdAt === 'number'
      ? { state: value.state, createdAt: value.createdAt }
      : null;
  } catch {
    return null;
  }
}
