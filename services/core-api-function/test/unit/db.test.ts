import { describe, expect, it } from 'vitest';
import { isDatabaseUnavailable } from '../../src/db.ts';

const withCode = (code: string) => Object.assign(new Error('x'), { code });

describe('isDatabaseUnavailable', () => {
  it.each(['55P03', '57014', '40P01', '08006', '57P01', '53300', 'ECONNREFUSED', 'ECONNRESET'])(
    '%s passes with time',
    (code) => {
      expect(isDatabaseUnavailable(withCode(code))).toBe(true);
    },
  );

  it.each([
    'timeout exceeded when trying to connect',
    'Connection terminated unexpectedly',
    'Connection terminated due to connection timeout',
  ])('the pool says: %s', (message) => {
    expect(isDatabaseUnavailable(new Error(message))).toBe(true);
  });

  it.each([withCode('23505'), withCode('42703'), new Error('x'), new TypeError('x'), null, 'x'])(
    'anything else is a bug (%#)',
    (error) => {
      expect(isDatabaseUnavailable(error)).toBe(false);
    },
  );
});
