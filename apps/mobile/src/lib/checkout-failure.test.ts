import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { classifyCheckoutError, isRetrySafe } from './checkout-failure';

const failure = (
  status: number,
  code: string | null,
  body: Record<string, unknown> = {},
  retryAfter: number | null = null,
) => classifyCheckoutError(new ApiError('x', status, code, body as never, retryAfter));

describe('classifyCheckoutError', () => {
  it('offers a retry with the same key when it is unknown whether the order exists', () => {
    for (const unsure of [failure(0, 'timeout'), failure(0, 'network_error'), failure(503, null)]) {
      expect(isRetrySafe(unsure)).toBe(true);
    }
  });

  it('reads the new total and the stock left', () => {
    expect(failure(409, 'price_changed', { total_uzs: 9000 })).toEqual({
      kind: 'price_changed',
      newTotal: 9000,
    });
    expect(failure(409, 'insufficient_stock', { available_quantity: 2, product_id: 'p1' })).toEqual(
      { kind: 'insufficient_stock', available: 2, productId: 'p1' },
    );
  });

  it('puts a refused field next to its input', () => {
    expect(
      failure(422, 'validation_error', {
        details: [{ loc: ['body', 'recipient_phone'], msg: 'bad', type: 'value_error' }],
      }),
    ).toMatchObject({ kind: 'validation', fields: { recipientPhone: { kind: 'invalid' } } });
  });

  it('never asks for less than a moment or more than two minutes of patience', () => {
    expect(failure(429, 'rate_limited', {}, 7)).toEqual({ kind: 'rate_limited', seconds: 7 });
    expect(failure(429, 'rate_limited', {}, 9999)).toEqual({ kind: 'rate_limited', seconds: 120 });
    expect(failure(429, 'rate_limited')).toEqual({ kind: 'rate_limited', seconds: 10 });
  });

  it('treats an unexpected exception as a server problem', () => {
    expect(classifyCheckoutError(new Error('boom'))).toEqual({ kind: 'server' });
  });
});
