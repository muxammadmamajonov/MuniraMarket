import type { OrderSummary } from '@muniramarket/contracts';
import { describe, expect, it } from 'vitest';
import {
  ATTEMPT_MAX_AGE_MS,
  attemptKey,
  findOrderForAttempt,
  parseAttempt,
  type AttemptStore,
} from './order-attempt';

function memory(): AttemptStore & { value: string | null } {
  const store = {
    value: null as string | null,
    read: () => Promise.resolve(store.value),
    write: (value: string) => {
      store.value = value;
      return Promise.resolve();
    },
    remove: () => {
      store.value = null;
      return Promise.resolve();
    },
  };
  return store;
}

let made = 0;
const generate = () => `key-${String((made += 1)).padStart(16, '0')}`;
const request = { body: '{"address":"Navoiy 1"}', owner: 'u1', totalUzs: 5000 };

describe('attemptKey', () => {
  it('reuses the key for the same order, even after the app was closed', async () => {
    const store = memory();
    const first = await attemptKey(store, request, generate, 1000);
    expect(await attemptKey(store, request, generate, 2000)).toBe(first);
  });

  it('makes a new key for another order, person or day', async () => {
    const store = memory();
    const first = await attemptKey(store, request, generate, 1000);
    const other = await attemptKey(store, { ...request, body: '{}' }, generate, 1000);
    const person = await attemptKey(store, { ...request, owner: 'u2' }, generate, 1000);
    const later = await attemptKey(
      store,
      { ...request, owner: 'u2' },
      generate,
      1001 + ATTEMPT_MAX_AGE_MS,
    );
    expect(new Set([first, other, person, later]).size).toBe(4);
  });

  it('does not send an order whose key could not be stored', async () => {
    const store = { ...memory(), write: () => Promise.reject(new Error('disk full')) };
    await expect(attemptKey(store, request, generate)).rejects.toThrow('disk full');
  });

  it('stores no part of the address', async () => {
    const store = memory();
    await attemptKey(store, request, generate);
    expect(store.value).not.toContain('Navoiy');
  });
});

describe('parseAttempt', () => {
  it('rejects damaged records', () => {
    for (const raw of [null, '', '[]', 'null', '{"key":"short"}'])
      expect(parseAttempt(raw, 0)).toBeNull();
  });
});

describe('findOrderForAttempt', () => {
  const attempt = {
    key: 'k'.repeat(16),
    bodyHash: '0'.repeat(16),
    owner: 'u1',
    totalUzs: 5000,
    createdAt: Date.parse('2026-12-29T10:00:00Z'),
  };
  const order = (created_at: string, total_uzs: number) =>
    ({ id: created_at, created_at, total_uzs }) as OrderSummary;

  it('finds the order with this total placed at about that time', () => {
    const match = order('2026-12-29T09:55:00Z', 5000);
    expect(
      findOrderForAttempt(attempt, [
        order('2026-12-29T10:01:00Z', 7000),
        match,
        order('2026-12-28T10:00:00Z', 5000),
      ]),
    ).toBe(match);
    expect(findOrderForAttempt(attempt, [order('2026-12-28T10:00:00Z', 5000)])).toBeNull();
  });
});
