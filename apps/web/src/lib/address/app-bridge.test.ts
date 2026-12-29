import { afterEach, describe, expect, it, vi } from 'vitest';
import { initialAppAddress, postToApp } from './app-bridge';

const ADDRESS = {
  lat: 41.31,
  lon: 69.27,
  street: 'Test ko‘chasi',
  house: '1',
  apartment: '',
  entrance: '',
  floor: '',
  landmark: '',
};

afterEach(() => {
  Reflect.deleteProperty(window, 'ReactNativeWebView');
  Reflect.deleteProperty(window, '__MM_ADDRESS__');
});

describe('app address bridge', () => {
  it('reads the address the app set, and nothing malformed', () => {
    expect(initialAppAddress()).toBeNull();
    Object.assign(window, { __MM_ADDRESS__: ADDRESS });
    expect(initialAppAddress()).toEqual(ADDRESS);
    Object.assign(window, { __MM_ADDRESS__: { ...ADDRESS, lat: 'x' } });
    expect(initialAppAddress()).toBeNull();
  });

  it('posts to the app only inside its web view', () => {
    expect(postToApp({ type: 'close' })).toBe(false);
    const postMessage = vi.fn();
    Object.assign(window, { ReactNativeWebView: { postMessage } });
    expect(postToApp({ type: 'address', address: ADDRESS })).toBe(true);
    expect(JSON.parse(postMessage.mock.calls[0]?.[0] as string)).toEqual({
      type: 'address',
      address: ADDRESS,
    });
  });
});
