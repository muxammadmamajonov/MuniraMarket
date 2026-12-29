import AsyncStorage from '@react-native-async-storage/async-storage';
import type { UserPublic } from '@muniramarket/contracts';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { AccountClient } from '@/lib/account-api';
import { ApiError } from '@/lib/api';
import { API_ORIGIN } from '@/lib/config';
import { websiteLocale } from '@/lib/locale';
import {
  SIGN_IN_LINK,
  isSignInLink,
  parsePendingSignIn,
  parseSignInReturn,
  stateOf,
  type PendingSignIn,
} from '@/lib/sign-in';
import { useLocale } from './locale';

const PENDING_KEY = 'mm.signIn';
/** On Android the browser closes slightly before the link arrives. */
const LINK_GRACE_MS = 1_500;

export type SignInFailure =
  'cancelled' | 'failed' | 'offline' | 'disabled' | 'blocked' | 'rateLimited' | 'unavailable';

type Session =
  | { status: 'loading' | 'anonymous' | 'error'; user: null }
  | { status: 'authenticated'; user: UserPublic };

function failureOf(error: unknown): SignInFailure {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.status === 0) return 'offline';
  if (error.code === 'account_blocked') return 'blocked';
  if (error.status === 429) return 'rateLimited';
  if (error.status === 404) return 'disabled';
  return error.status >= 500 ? 'unavailable' : 'failed';
}

type Outcome = { user: UserPublic } | { failure: SignInFailure };

/** One session per app; lives outside React so late links and screens share it. */
class SessionStore {
  readonly client: AccountClient;
  private session: Session = { status: 'loading', user: null };
  private readonly listeners = new Set<(session: Session) => void>();
  private finishing: Promise<Outcome | null> | null = null;

  constructor() {
    this.client = new AccountClient(API_ORIGIN, () =>
      this.set({ status: 'anonymous', user: null }),
    );
  }

  get current(): Session {
    return this.session;
  }

  subscribe(listener: (session: Session) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Re-reads the session. Without a connection a signed-in customer stays signed in. */
  async refresh(): Promise<UserPublic | null> {
    try {
      const user = await this.client.session();
      this.set(
        user === null ? { status: 'anonymous', user: null } : { status: 'authenticated', user },
      );
      return user;
    } catch {
      if (this.session.user === null) this.set({ status: 'error', user: null });
      return this.session.user;
    }
  }

  async signIn(locale: string): Promise<SignInFailure | null> {
    try {
      const url = await this.client.startSignIn(`/${locale}/auth/app`);
      const state = stateOf(url);
      if (state === null) return 'failed';
      const pending: PendingSignIn = { state, createdAt: Date.now() };
      await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(pending));
      const result = await WebBrowser.openAuthSessionAsync(url, SIGN_IN_LINK);
      let outcome = result.type === 'success' ? await this.finish(result.url) : null;
      if (outcome === null && Platform.OS === 'android') {
        await new Promise((resolve) => setTimeout(resolve, LINK_GRACE_MS));
      }
      outcome ??= await this.finishing;
      if (outcome === null) return this.session.user === null ? 'cancelled' : null;
      return 'failure' in outcome ? outcome.failure : null;
    } catch (error) {
      return failureOf(error);
    }
  }

  /**
   * Completes the login a link belongs to. The browser result and the system's link event may
   * both deliver it, so the login is used up first. `null`: not a login this app is waiting for.
   */
  finish(url: string): Promise<Outcome | null> {
    if (!isSignInLink(url)) return Promise.resolve(null);
    this.finishing ??= this.complete(url).finally(() => {
      // Kept for a moment so that both callers see one result.
      setTimeout(() => {
        this.finishing = null;
      }, LINK_GRACE_MS * 2);
    });
    return this.finishing;
  }

  private async complete(url: string): Promise<Outcome | null> {
    const pending = parsePendingSignIn(await AsyncStorage.getItem(PENDING_KEY).catch(() => null));
    const answer = parseSignInReturn(url, pending);
    if (answer === null) return null;
    await AsyncStorage.removeItem(PENDING_KEY).catch(() => {});
    if (answer === 'cancelled') return { failure: 'cancelled' };
    try {
      const user = await this.client.completeSignIn(answer.state, answer.code);
      this.set({ status: 'authenticated', user });
      return { user };
    } catch (error) {
      return { failure: failureOf(error) };
    }
  }

  async signOut(): Promise<void> {
    await this.client.signOut();
    this.set({ status: 'anonymous', user: null });
  }

  /** The account as the server just returned it after a change. */
  applyUser(user: UserPublic): void {
    if (this.session.user?.id === user.id) this.set({ status: 'authenticated', user });
  }

  private set(session: Session): void {
    this.session = session;
    for (const listener of this.listeners) listener(session);
  }
}

const store = new SessionStore();

interface SessionContextValue {
  status: Session['status'];
  user: UserPublic | null;
  client: AccountClient;
  /** Opens Telegram's sign-in page. `null` when signed in, else why not. */
  signIn: () => Promise<SignInFailure | null>;
  signOut: () => Promise<void>;
  refresh: () => Promise<UserPublic | null>;
  applyUser: (user: UserPublic) => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/** The customer's account: the same one, with the same cart and orders, as on the website. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const { locale } = useLocale();
  const [session, setSession] = useState<Session>(store.current);

  useEffect(() => {
    const unsubscribe = store.subscribe(setSession);
    // The system may have closed the app while Telegram was open: the link then starts it anew.
    const link = Linking.addEventListener('url', ({ url }) => void store.finish(url));
    void (async () => {
      const url = await Linking.getInitialURL().catch(() => null);
      const outcome = url === null ? null : await store.finish(url);
      if (outcome === null || 'failure' in outcome) await store.refresh();
    })();
    const focus = AppState.addEventListener('change', (state) => {
      if (state === 'active') void store.refresh();
    });
    return () => {
      unsubscribe();
      link.remove();
      focus.remove();
    };
  }, []);

  return (
    <SessionContext
      value={{
        status: session.status,
        user: session.user,
        client: store.client,
        signIn: () => store.signIn(websiteLocale(locale)),
        signOut: () => store.signOut(),
        refresh: () => store.refresh(),
        applyUser: (user) => store.applyUser(user),
      }}
    >
      {children}
    </SessionContext>
  );
}

export function useSession(): SessionContextValue {
  const value = use(SessionContext);
  if (value === null) throw new Error('useSession must be used inside <SessionProvider>');
  return value;
}
