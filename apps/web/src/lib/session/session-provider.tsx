'use client';

import type {
  SessionResponse,
  TelegramInitDataAuthRequest,
  TelegramOidcStartRequest,
  TelegramOidcStartResponse,
  UserPublic,
} from '@muniramarket/contracts';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { claimDeliveryAddress, forgetDeliveryAddress } from '@/lib/address/storage';
import { ApiRequestError, apiPath, readJson } from '@/lib/api/errors';
import { reportNetworkFailure, reportNetworkSuccess, useOnReconnect } from '@/lib/network-status';
import { useTelegram } from '@/lib/telegram';

export type SessionStatus = 'loading' | 'authenticated' | 'anonymous' | 'error';

export interface SessionContextValue {
  status: SessionStatus;
  user: UserPublic | null;
  /** Why `status` is `error`; otherwise `null`. */
  error: ApiRequestError | null;
  /**
   * `fetch` for same-origin API calls. `path` is relative to `/api/v1` (for example `/cart`).
   * Sends the session cookie, adds `X-CSRF-Token` on unsafe methods and, on a 403 `csrf_failed`,
   * refreshes the session once and retries once. Resolves with the raw `Response` (also for
   * non-2xx); rejects with a network {@link ApiRequestError} when there is no response.
   */
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>;
  /** Re-runs session establishment (cookie check, then Mini App init-data login). */
  retry: () => void;
  /**
   * Starts "Sign in with Telegram" (OIDC, run by the Core API): `POST /auth/telegram/oidc/start`
   * with `returnTo` (a locale-prefixed path of this origin) and resolves with the Telegram
   * authorization URL the caller must navigate to top-level (`window.location.assign`). After the
   * login Telegram sends the browser to the API's callback, which redirects back to `returnTo` with
   * the session cookie set. Rejects with {@link ApiRequestError}.
   */
  startTelegramLogin: (returnTo: string) => Promise<string>;
  /** Ends the session on the server; forgets the CSRF token and the address kept on this device. */
  logout: () => Promise<void>;
  /**
   * Re-reads `GET /auth/session` without showing a loading state (for example after the bot
   * stored a shared phone). Resolves with the fresh user, or `null` when it could not be read.
   */
  refresh: () => Promise<UserPublic | null>;
  /** Replaces the signed-in user with one the API just returned (e.g. `PUT /me/language`). */
  applyUser: (user: UserPublic) => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

interface SessionState {
  status: SessionStatus;
  user: UserPublic | null;
  error: ApiRequestError | null;
}

const LOADING: SessionState = { status: 'loading', user: null, error: null };

type Outcome =
  | { kind: 'ok'; session: SessionResponse }
  | { kind: 'anonymous' }
  | { kind: 'error'; error: ApiRequestError };

const JSON_HEADERS = { accept: 'application/json', 'content-type': 'application/json' } as const;
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** The authorization URL must be an absolute http(s) URL (Telegram's, or a local fake in E2E). */
function isNavigableUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/** `fetch` against the same-origin API, reporting reachability to the offline banner. */
async function sameOriginFetch(path: string, init: RequestInit): Promise<Response> {
  try {
    const response = await fetch(apiPath(path), { ...init, credentials: 'same-origin' });
    reportNetworkSuccess();
    return response;
  } catch (cause) {
    reportNetworkFailure();
    throw ApiRequestError.network(cause);
  }
}

async function readOutcome(response: Response): Promise<Outcome> {
  if (response.ok) return { kind: 'ok', session: await readJson<SessionResponse>(response) };
  return { kind: 'error', error: await ApiRequestError.fromResponse(response) };
}

/**
 * The Telegram user id inside the raw `initData` string, or `null`. Used ONLY to notice that the
 * cookie belongs to another Telegram account (the Telegram apps share one WebView cookie jar
 * between all accounts on the device); it is never sent anywhere as proof of identity — the
 * server re-verifies the signed `initData` itself.
 */
export function initDataUserId(initData: string): number | null {
  try {
    const raw = new URLSearchParams(initData).get('user');
    if (raw === null) return null;
    const id: unknown = (JSON.parse(raw) as { id?: unknown } | null)?.id;
    return typeof id === 'number' && Number.isSafeInteger(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * 1. `GET /auth/session`. 200 -> signed in, unless inside Telegram the cookie belongs to a
 *    different Telegram account than the one opening the Mini App (go to 2).
 * 2. 401 and we run inside Telegram -> `POST /auth/telegram/init-data` with the raw signed
 *    `initData` string only. Identity comes from the server verifying that signature; nothing from
 *    `initDataUnsafe` (such as `user.id`) is ever sent. The server replaces the old session.
 * 3. 401 in a plain browser -> anonymous (browsing still works).
 */
async function establishSession(initData: string): Promise<Outcome> {
  try {
    const session = await sameOriginFetch('/auth/session', {
      method: 'GET',
      headers: { accept: 'application/json' },
    });
    // 200 -> signed in; anything but 401 -> a real error (401 is the normal "no session" answer).
    if (session.status !== 401) {
      const outcome = await readOutcome(session);
      if (outcome.kind !== 'ok' || initData === '') return outcome;
      const launching = initDataUserId(initData);
      if (launching === null || launching === outcome.session.user.telegram_user_id) {
        return outcome;
      }
      // Another Telegram account on this device: sign in as the one opening the Mini App.
    } else if (initData === '') {
      return { kind: 'anonymous' };
    }

    const body: TelegramInitDataAuthRequest = { init_data: initData };
    const login = await sameOriginFetch('/auth/telegram/init-data', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(body),
    });
    return await readOutcome(login);
  } catch (error) {
    return {
      kind: 'error',
      error: error instanceof ApiRequestError ? error : ApiRequestError.network(error),
    };
  }
}

async function isCsrfFailure(response: Response): Promise<boolean> {
  try {
    const body: unknown = await response.clone().json();
    const code = (body as { error?: { code?: unknown } } | null)?.error?.code;
    return code === 'csrf_failed';
  } catch {
    return false;
  }
}

/**
 * Holds the browser session. The CSRF token lives in memory only (never localStorage), the
 * session cookie itself is HttpOnly and managed by the browser.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const telegram = useTelegram();
  const initData = telegram.kind === 'telegram' ? telegram.initData : '';
  // Telegram's script is still loading: stay in `loading` rather than call them signed out.
  const undecided = telegram.kind === 'browser' && telegram.pending === true;

  const [state, setState] = useState<SessionState>(LOADING);
  const [attempt, setAttempt] = useState(0);
  const csrfToken = useRef<string | null>(null);
  const initDataRef = useRef(initData);

  useEffect(() => {
    initDataRef.current = initData;
  }, [initData]);

  const apply = useCallback((outcome: Outcome) => {
    if (outcome.kind === 'ok') {
      csrfToken.current = outcome.session.csrf_token;
      // Before anything renders for this account.
      claimDeliveryAddress(outcome.session.user.id);
      setState({ status: 'authenticated', user: outcome.session.user, error: null });
    } else if (outcome.kind === 'anonymous') {
      csrfToken.current = null;
      setState({ status: 'anonymous', user: null, error: null });
    } else {
      csrfToken.current = null;
      setState({ status: 'error', user: null, error: outcome.error });
    }
  }, []);

  // Establish the session on mount, and again when Telegram's init data becomes available (the
  // first render is always the "browser" snapshot) or the user retries.
  useEffect(() => {
    if (undecided) return undefined;
    let cancelled = false;
    // Start on the next tick: right after hydration the Telegram snapshot flips from "browser" to
    // the real value and re-runs this effect, which would otherwise send a wasted first request.
    const timer = setTimeout(() => {
      void establishSession(initData).then((outcome) => {
        if (!cancelled) apply(outcome);
      });
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [initData, undecided, attempt, apply]);

  const apiFetch = useCallback(
    async (path: string, init: RequestInit = {}): Promise<Response> => {
      const method = (init.method ?? 'GET').toUpperCase();
      const unsafe = UNSAFE_METHODS.has(method);

      const send = (): Promise<Response> => {
        const headers = new Headers(init.headers);
        if (!headers.has('accept')) headers.set('accept', 'application/json');
        if (unsafe && csrfToken.current !== null) headers.set('X-CSRF-Token', csrfToken.current);
        return sameOriginFetch(path, { ...init, method, headers });
      };

      const response = await send();
      if (!unsafe || response.status !== 403 || !(await isCsrfFailure(response))) return response;

      // The token is stale (session rotated or expired): refresh it once and retry once.
      const outcome = await establishSession(initDataRef.current);
      apply(outcome);
      return outcome.kind === 'ok' ? send() : response;
    },
    [apply],
  );

  const retry = useCallback(() => {
    setState(LOADING);
    setAttempt((value) => value + 1);
  }, []);

  // Signing in failed for want of a connection: try again as soon as there is one.
  useOnReconnect(() => {
    if (state.status === 'error') retry();
  });

  const startTelegramLogin = useCallback(async (returnTo: string): Promise<string> => {
    // No CSRF token yet (there is no session); the API checks the trusted `Origin` instead.
    const body: TelegramOidcStartRequest = { return_to: returnTo };
    const response = await sameOriginFetch('/auth/telegram/oidc/start', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(body),
    });
    if (!response.ok) throw await ApiRequestError.fromResponse(response);
    const { authorization_url: url } = await readJson<TelegramOidcStartResponse>(response);
    if (!isNavigableUrl(url)) {
      throw new ApiRequestError({
        status: response.status,
        code: 'invalid_response',
        message: 'Unexpected sign-in response',
      });
    }
    return url;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    const response = await apiFetch('/auth/logout', { method: 'POST' });
    // 401 means the session is already gone, which is the state we want.
    if (!response.ok && response.status !== 401) throw await ApiRequestError.fromResponse(response);
    forgetDeliveryAddress();
    apply({ kind: 'anonymous' });
  }, [apiFetch, apply]);

  const refresh = useCallback(async (): Promise<UserPublic | null> => {
    try {
      const response = await sameOriginFetch('/auth/session', {
        method: 'GET',
        headers: { accept: 'application/json' },
      });
      if (!response.ok) return null;
      const session = await readJson<SessionResponse>(response);
      apply({ kind: 'ok', session });
      return session.user;
    } catch {
      return null;
    }
  }, [apply]);

  const applyUser = useCallback((user: UserPublic) => {
    setState((current) => (current.status === 'authenticated' ? { ...current, user } : current));
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({ ...state, apiFetch, retry, startTelegramLogin, logout, refresh, applyUser }),
    [state, apiFetch, retry, startTelegramLogin, logout, refresh, applyUser],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (value === null) throw new Error('useSession must be used inside <SessionProvider>.');
  return value;
}
