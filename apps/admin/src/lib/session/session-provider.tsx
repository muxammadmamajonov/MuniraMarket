'use client';

import type {
  SessionResponse,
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
import { ApiRequestError, apiPath, readJson } from '@/lib/api/errors';
import { isAdmin, isStaff } from '@/lib/roles';

export type SessionStatus = 'loading' | 'authenticated' | 'anonymous' | 'error';

export interface SessionContextValue {
  status: SessionStatus;
  user: UserPublic | null;
  /** True only for a signed-in operator/admin. Everything that reads order data is gated on it. */
  isStaff: boolean;
  /**
   * True only for a signed-in admin. UI convenience (navigation, admin-only pages): Core API
   * re-reads the role on every request and answers 403 to an operator regardless.
   */
  isAdmin: boolean;
  /** Why `status` is `error`; otherwise `null`. */
  error: ApiRequestError | null;
  /**
   * `fetch` for same-origin API calls. `path` is relative to `/api/v1` (for example
   * `/admin/orders`). Sends the session cookie, adds `X-CSRF-Token` on unsafe methods and, on a
   * 403 `csrf_failed`, refreshes the session once and retries once. A 401 from anything but the
   * `/auth/*` routes means the session is gone: the provider moves to `anonymous` (the gate then
   * shows sign-in). Resolves with the raw `Response` (also for non-2xx); rejects with an
   * {@link ApiRequestError} when there is no response, or when that session refresh failed.
   */
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>;
  /** Re-runs session establishment. */
  retry: () => void;
  /**
   * Starts "Sign in with Telegram" (OIDC, run by the Core API): `POST /auth/telegram/oidc/start`
   * with `returnTo` (a locale-prefixed path of this origin) and resolves with the Telegram
   * authorization URL the caller must navigate to top-level (`window.location.assign`). After the
   * login Telegram sends the browser to the API's callback, which redirects back to `returnTo` with
   * the session cookie set. Rejects with {@link ApiRequestError}.
   */
  startTelegramLogin: (returnTo: string) => Promise<string>;
  /** Ends the session on the server and forgets the CSRF token. */
  logout: () => Promise<void>;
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

/**
 * `fetch` against the same-origin API. No `mode` is set on purpose: the default (`cors`, which for
 * a same-origin URL is just a normal request) is what makes the browser send `Origin` on unsafe
 * methods even under `Referrer-Policy: no-referrer`; Core API's CSRF check needs it.
 */
async function sameOriginFetch(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(apiPath(path), { ...init, credentials: 'same-origin' });
  } catch (cause) {
    throw ApiRequestError.network(cause);
  }
}

async function readOutcome(response: Response): Promise<Outcome> {
  if (response.ok) return { kind: 'ok', session: await readJson<SessionResponse>(response) };
  return { kind: 'error', error: await ApiRequestError.fromResponse(response) };
}

/**
 * `GET /auth/session`: 200 -> signed in, 401 `session_required` -> anonymous, anything else (a bare
 * 401 from a wrong gateway secret included) -> an error, so a misconfiguration is not shown as
 * "please sign in".
 */
async function establishSession(): Promise<Outcome> {
  try {
    const response = await sameOriginFetch('/auth/session', {
      method: 'GET',
      headers: { accept: 'application/json' },
    });
    if (response.status === 401 && (await hasErrorCode(response, 'session_required'))) {
      return { kind: 'anonymous' };
    }
    return await readOutcome(response);
  } catch (error) {
    return {
      kind: 'error',
      error: error instanceof ApiRequestError ? error : ApiRequestError.network(error),
    };
  }
}

async function hasErrorCode(response: Response, code: string): Promise<boolean> {
  try {
    const body: unknown = await response.clone().json();
    return (body as { error?: { code?: unknown } } | null)?.error?.code === code;
  } catch {
    return false;
  }
}

function isCsrfFailure(response: Response): Promise<boolean> {
  return hasErrorCode(response, 'csrf_failed');
}

/**
 * Holds the browser session. The CSRF token lives in memory only (never localStorage); the session
 * cookie itself is HttpOnly and managed by the browser. Whether the user may see order data is
 * decided by `isStaff` (see `components/admin-shell.tsx`) and, independently, by Core API.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>(LOADING);
  const [attempt, setAttempt] = useState(0);
  const csrfToken = useRef<string | null>(null);
  /**
   * Bumped whenever the session is decided by something other than the establishing request
   * (login, logout, a 401). A slow `GET /auth/session` that started earlier must not overwrite
   * that newer result, e.g. the callback page's login racing the initial session check.
   */
  const epoch = useRef(0);

  const apply = useCallback((outcome: Outcome) => {
    if (outcome.kind === 'ok') {
      csrfToken.current = outcome.session.csrf_token;
      setState({ status: 'authenticated', user: outcome.session.user, error: null });
    } else if (outcome.kind === 'anonymous') {
      csrfToken.current = null;
      setState({ status: 'anonymous', user: null, error: null });
    } else {
      csrfToken.current = null;
      setState({ status: 'error', user: null, error: outcome.error });
    }
  }, []);

  // Establish the session on mount and whenever the user retries.
  useEffect(() => {
    let cancelled = false;
    const started = epoch.current;
    void establishSession().then((outcome) => {
      if (!cancelled && started === epoch.current) apply(outcome);
    });
    return () => {
      cancelled = true;
    };
  }, [attempt, apply]);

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

      let response = await send();
      if (unsafe && response.status === 403 && (await isCsrfFailure(response))) {
        // The token is stale (session rotated or expired): refresh it once and retry once.
        const outcome = await establishSession();
        // An outage says nothing about the session: only this request fails. Applying it would
        // replace the page, and whatever is typed in it, with an error screen.
        if (outcome.kind === 'error') throw outcome.error;
        apply(outcome);
        if (outcome.kind === 'ok') response = await send();
      }

      if (
        response.status === 401 &&
        !path.startsWith('/auth/') &&
        (await hasErrorCode(response, 'session_required'))
      ) {
        // The session ended (expired, logged out elsewhere): back to sign-in. Other 401s (a bare
        // one means the gateway secret is wrong) stay errors on the current page.
        epoch.current += 1;
        apply({ kind: 'anonymous' });
      }
      return response;
    },
    [apply],
  );

  const retry = useCallback(() => {
    setState(LOADING);
    setAttempt((value) => value + 1);
  }, []);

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
    epoch.current += 1;
    apply({ kind: 'anonymous' });
  }, [apiFetch, apply]);

  const value = useMemo<SessionContextValue>(
    () => ({
      ...state,
      isStaff: isStaff(state.user),
      isAdmin: isAdmin(state.user),
      apiFetch,
      retry,
      startTelegramLogin,
      logout,
    }),
    [state, apiFetch, retry, startTelegramLogin, logout],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (value === null) throw new Error('useSession must be used inside <SessionProvider>.');
  return value;
}
