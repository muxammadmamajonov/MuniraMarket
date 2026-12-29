import { expect, it, vi } from 'vitest';
import { isOnline, reportConnection, subscribeConnection } from './connection';

it('tells its listeners about changes only', () => {
  const listener = vi.fn();
  const stop = subscribeConnection(listener);
  reportConnection(true);
  expect(listener).not.toHaveBeenCalled();
  reportConnection(false);
  reportConnection(false);
  expect(isOnline()).toBe(false);
  expect(listener).toHaveBeenCalledTimes(1);
  stop();
  reportConnection(true);
  expect(isOnline()).toBe(true);
  expect(listener).toHaveBeenCalledTimes(1);
});
