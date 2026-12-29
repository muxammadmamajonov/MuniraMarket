import type { OrderSummary } from '@muniramarket/contracts';

/**
 * Protection against placing one order twice.
 *
 * The API treats the same `Idempotency-Key` with the same body as the same order: a retry returns
 * the order that already exists. So an identical request (lost connection, timeout, the app closed
 * meanwhile) must reuse its key, and any change to the body must use a new one. The attempt is
 * saved before the request leaves the phone and kept until an order is known to exist.
 *
 * Only a hash of the body is stored, never the name, phone or address in it.
 */
export interface OrderAttempt {
  key: string;
  bodyHash: string;
  /** User id: another account on this phone never reuses the attempt. */
  owner: string;
  totalUzs: number;
  createdAt: number;
}

export interface AttemptStore {
  read: () => Promise<string | null>;
  write: (value: string) => Promise<void>;
  remove: () => Promise<void>;
}

export const ATTEMPT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** The phone's clock may differ from the server's by this much. */
export const CLOCK_SKEW_MS = 10 * 60 * 1000;

const KEY = /^[A-Za-z0-9_-]{16,128}$/;
const HASH = /^[0-9a-f]{16}$/;

/** cyrb64: not a security measure, it only tells equal bodies apart from different ones. */
export function hashBody(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex = (value: number) => (value >>> 0).toString(16).padStart(8, '0');
  return hex(h2) + hex(h1);
}

/** A stored attempt; `null` when there is none or it is malformed, too old or from the future. */
export function parseAttempt(raw: string | null, now: number): OrderAttempt | null {
  if (raw === null) return null;
  let value: Partial<OrderAttempt> | null;
  try {
    value = JSON.parse(raw) as Partial<OrderAttempt> | null;
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { key, bodyHash, owner, totalUzs, createdAt } = value;
  if (typeof key !== 'string' || !KEY.test(key)) return null;
  if (typeof bodyHash !== 'string' || !HASH.test(bodyHash)) return null;
  if (typeof owner !== 'string' || owner === '') return null;
  if (typeof totalUzs !== 'number' || !Number.isSafeInteger(totalUzs)) return null;
  if (typeof createdAt !== 'number' || !Number.isFinite(createdAt)) return null;
  const age = now - createdAt;
  if (age < 0 || age > ATTEMPT_MAX_AGE_MS) return null;
  return { key, bodyHash, owner, totalUzs, createdAt };
}

/**
 * The key for this body: the stored one when the same person already tried exactly this order,
 * else a new one. It is stored before it is returned; if that fails the order is not sent, because
 * a retry after a crash could then create a second one.
 */
export async function attemptKey(
  store: AttemptStore,
  request: { body: string; owner: string; totalUzs: number },
  generate: () => string,
  now: number = Date.now(),
): Promise<string> {
  const bodyHash = hashBody(request.body);
  const stored = parseAttempt(await store.read(), now);
  if (stored?.owner === request.owner && stored.bodyHash === bodyHash) return stored.key;
  const attempt: OrderAttempt = {
    key: generate(),
    bodyHash,
    owner: request.owner,
    totalUzs: request.totalUzs,
    createdAt: now,
  };
  await store.write(JSON.stringify(attempt));
  return attempt.key;
}

/**
 * The order an unconfirmed attempt most likely created, among the customer's newest ones. Only
 * meaningful when the cart came back empty: placing an order empties the cart on the server.
 */
export function findOrderForAttempt(
  attempt: OrderAttempt,
  orders: readonly OrderSummary[],
): OrderSummary | null {
  const earliest = attempt.createdAt - CLOCK_SKEW_MS;
  return (
    orders.find(
      (order) => order.total_uzs === attempt.totalUzs && Date.parse(order.created_at) >= earliest,
    ) ?? null
  );
}
