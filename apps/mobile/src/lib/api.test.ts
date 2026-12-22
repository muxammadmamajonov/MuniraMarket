import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, fetchCategories, fetchProduct, shouldRetry } from './api';

const ORIGIN = 'https://shop.test';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('shouldRetry', () => {
  it('does not repeat a request the server refused', () => {
    expect(shouldRetry(0, new ApiError('bad query', 422, null))).toBe(false);
  });

  it('repeats a timeout once and other failures twice', () => {
    const timeout = new ApiError('aborted', 0, 'timeout');
    expect([0, 1].map((count) => shouldRetry(count, timeout))).toEqual([true, false]);
    const down = new ApiError('HTTP 503', 503, null);
    expect([0, 1, 2].map((count) => shouldRetry(count, down))).toEqual([true, true, false]);
  });
});

describe('requests', () => {
  it('gives up when the body stalls after the headers arrived', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          }),
      }),
    );
    const result = expect(fetchCategories(ORIGIN)).rejects.toMatchObject({
      status: 0,
      code: 'timeout',
    });
    await vi.advanceTimersByTimeAsync(10_000);
    await result;
  });

  it('keeps the status and code of an error answer, and maps 404 to null for a product', async () => {
    const answer = (status: number) =>
      vi.stubGlobal('fetch', () =>
        Promise.resolve({
          ok: false,
          status,
          json: () => Promise.resolve({ error: { code: 'nope', message: 'No' } }),
        }),
      );
    answer(503);
    await expect(fetchCategories(ORIGIN)).rejects.toMatchObject({ status: 503, code: 'nope' });
    answer(404);
    await expect(fetchProduct(ORIGIN, 'gone')).resolves.toBeNull();
  });
});
