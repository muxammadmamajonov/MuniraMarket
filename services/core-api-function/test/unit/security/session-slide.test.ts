import { describe, expect, it } from 'vitest';
import type { SessionData } from '../../../src/http/context.ts';
import {
  hashToken,
  newToken,
  type PostgresSessionStore,
  SessionManager,
  shouldSlide,
  SLIDE_MIN_INTERVAL_SECONDS,
  type StoredRecord,
} from '../../../src/security/session.ts';

const DAY = 86_400;
const POLICY = {
  idleTtlSeconds: 7 * DAY,
  absoluteTtlSeconds: 30 * DAY,
  rotateAfterSeconds: DAY,
  rotationGraceSeconds: 60,
};
const T0 = 1_800_000_000;

const data = (createdAt: number): SessionData => ({
  user_id: '00000000-0000-4000-8000-000000000001',
  telegram_user_id: 1,
  csrf_token: 'csrf',
  auth_method: 'telegram_init_data',
  created_at: createdAt,
  last_rotated_at: createdAt,
  entrance: 'storefront',
});

/** In-memory stand-in for the parts of PostgresSessionStore that `load()` uses. */
function fakeStore(record: StoredRecord | null) {
  const expires: Array<[string, number]> = [];
  let alive = true;
  const store = {
    get: async () => (alive ? record : null),
    expire: async (hash: string, ttl: number) => {
      expires.push([hash, ttl]);
      return alive;
    },
    delete: async () => {
      alive = false;
    },
  };
  return { store: store as unknown as PostgresSessionStore, expires, kill: () => (alive = false) };
}

describe('shouldSlide', () => {
  it('writes when the expiry is unknown or at least an hour behind', () => {
    expect(shouldSlide(null, T0, 7 * DAY)).toBe(true);
    expect(shouldSlide(T0 - SLIDE_MIN_INTERVAL_SECONDS, T0, 7 * DAY)).toBe(true);
    expect(shouldSlide(T0 - SLIDE_MIN_INTERVAL_SECONDS + 1, T0, 7 * DAY)).toBe(false);
  });

  it('uses a tenth of a short idle TTL as the step', () => {
    expect(shouldSlide(T0 - 59, T0, 600)).toBe(false);
    expect(shouldSlide(T0 - 60, T0, 600)).toBe(true);
  });
});

describe('SessionManager.load expiry sliding', () => {
  const token = newToken();

  it('skips the write when the expiry was pushed recently', async () => {
    const now = T0 + 10;
    const { store, expires } = fakeStore({
      kind: 'session',
      data: data(T0),
      expiresAt: now + POLICY.idleTtlSeconds - 60, // slid a minute ago
    });
    const loaded = await new SessionManager(store, () => now, POLICY).load(token);
    expect(loaded?.data.user_id).toBe(data(T0).user_id);
    expect(expires).toEqual([]);
  });

  it('slides when the expiry is stale, and drops a session deleted meanwhile', async () => {
    const now = T0 + DAY;
    const stale = {
      kind: 'session' as const,
      data: data(T0),
      expiresAt: T0 + POLICY.idleTtlSeconds,
    };
    const live = fakeStore(stale);
    await new SessionManager(live.store, () => now, POLICY).load(token);
    expect(live.expires).toEqual([[hashToken(token), POLICY.idleTtlSeconds]]);

    const gone = fakeStore(stale);
    const manager = new SessionManager(gone.store, () => now, POLICY);
    const original = gone.store.expire.bind(gone.store);
    gone.store.expire = async (...args) => {
      gone.kill();
      return original(...args);
    };
    expect(await manager.load(token)).toBeNull();
  });

  it('never extends past the absolute lifetime', async () => {
    const now = T0 + 29 * DAY; // one day of absolute lifetime left
    const { store, expires } = fakeStore({
      kind: 'session',
      data: data(T0),
      expiresAt: T0 + 30 * DAY,
    });
    await new SessionManager(store, () => now, POLICY).load(token);
    expect(expires).toEqual([]);
  });
});
