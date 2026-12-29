import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountClient } from './account-api';

const ORIGIN = 'https://shop.test';

interface Call {
  method: string;
  path: string;
  headers: Headers;
  credentials: string | undefined;
}

/** Answers requests in order and records them. */
function server(...answers: [number, unknown, Record<string, string>?][]): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    calls.push({
      method: init.method ?? 'GET',
      path: String(url).replace(`${ORIGIN}/api/v1`, ''),
      headers: new Headers(init.headers),
      credentials: init.credentials,
    });
    const [status, body, headers] = answers.shift() ?? [500, {}];
    return Promise.resolve(
      new Response(status === 204 ? null : JSON.stringify(body), { status, headers }),
    );
  });
  return calls;
}

const session = (token: string): [number, unknown] => [
  200,
  { user: { id: 'u1' }, csrf_token: token },
];
const refusal = (status: number, code: string): [number, unknown] => [
  status,
  { error: { code, message: code } },
];

afterEach(() => vi.unstubAllGlobals());

describe('AccountClient', () => {
  it('sends the cookie, the origin and the CSRF token with a change', async () => {
    const calls = server(session('t1'), [200, { items: [] }]);
    const client = new AccountClient(ORIGIN);
    await client.session();
    await client.addToCart('p1', 2);
    expect(calls[1]).toMatchObject({ method: 'POST', path: '/cart/items', credentials: 'include' });
    expect(calls[1]?.headers.get('origin')).toBe(ORIGIN);
    expect(calls[1]?.headers.get('x-csrf-token')).toBe('t1');
  });

  it('refreshes a stale token once and repeats the order with the same key', async () => {
    const calls = server(session('old'), refusal(403, 'csrf_failed'), session('new'), [
      201,
      { id: 'o1' },
      { 'Idempotent-Replayed': 'true' },
    ]);
    const lost = vi.fn();
    const client = new AccountClient(ORIGIN, lost);
    await client.session();
    const result = await client.placeOrder({} as never, 'key-0000000000000001');
    expect(result).toEqual({ order: { id: 'o1' }, replayed: true });
    expect(calls.map((call) => call.path)).toEqual([
      '/auth/session',
      '/orders',
      '/auth/session',
      '/orders',
    ]);
    expect(calls[3]?.headers.get('x-csrf-token')).toBe('new');
    expect(calls[3]?.headers.get('idempotency-key')).toBe('key-0000000000000001');
    expect(lost).not.toHaveBeenCalled();
  });

  it('reports a session that ended, but not a missing one at start', async () => {
    const lost = vi.fn();
    const client = new AccountClient(ORIGIN, lost);
    server(refusal(401, 'session_required'));
    expect(await client.session()).toBeNull();
    expect(lost).not.toHaveBeenCalled();
    server(refusal(401, 'session_required'));
    await expect(client.cart()).rejects.toMatchObject({ status: 401 });
    expect(lost).toHaveBeenCalledOnce();
  });

  it('is signed out even when the server had already ended the session', async () => {
    server(session('t1'), refusal(401, 'session_required'));
    const client = new AccountClient(ORIGIN);
    await client.session();
    await expect(client.signOut()).resolves.toBeUndefined();
  });
});

describe('account data', () => {
  it('asks for one group of orders, and for all without a filter', async () => {
    const calls = server([200, { items: [] }], [200, { items: [] }]);
    const client = new AccountClient(ORIGIN);
    await client.orders(1, 20);
    await client.orders(2, 20, 'done');
    expect(calls.map((call) => call.path)).toEqual([
      '/orders?page=1&page_size=20',
      '/orders?page=2&page_size=20&status=done',
    ]);
  });

  it('changes and deletes with the session token', async () => {
    const calls = server(
      session('t1'),
      [200, { user: { id: 'u1', first_name: 'Vali' } }],
      [201, { id: 'a1' }],
      [204, null],
    );
    const client = new AccountClient(ORIGIN);
    await expect(client.updateProfile({ first_name: 'Vali' })).resolves.toMatchObject({
      first_name: 'Vali',
    });
    await client.createAddress({ lat: 41, lon: 69, street: 's', house: '1' } as never);
    await expect(client.deleteAddress('a/1')).resolves.toBeUndefined();
    const changes = calls.filter((call) => call.method !== 'GET');
    expect(changes.map((call) => `${call.method} ${call.path}`)).toEqual([
      'PATCH /me',
      'POST /me/addresses',
      'DELETE /me/addresses/a%2F1',
    ]);
  });
});
