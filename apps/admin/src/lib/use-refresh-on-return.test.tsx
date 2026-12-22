import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDLE_STOP_MS, POLL_MS, useRefreshOnReturn } from './use-refresh-on-return';

function setVisibility(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
}

beforeEach(() => {
  vi.useFakeTimers();
  setVisibility('visible');
});

afterEach(() => {
  vi.useRealTimers();
  setVisibility('visible');
});

describe('useRefreshOnReturn', () => {
  it('refreshes on focus and visibility, but not twice within 10 s', () => {
    const refresh = vi.fn();
    renderHook(() => useRefreshOnReturn(refresh));
    window.dispatchEvent(new Event('focus'));
    expect(refresh).not.toHaveBeenCalled(); // just mounted: the page loaded its own data
    vi.advanceTimersByTime(11_000);
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('polls every 2 min while visible and stays quiet while hidden', () => {
    const refresh = vi.fn();
    renderHook(() => useRefreshOnReturn(refresh));
    vi.advanceTimersByTime(POLL_MS - 1);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    setVisibility('hidden');
    vi.advanceTimersByTime(POLL_MS * 3);
    window.dispatchEvent(new Event('focus'));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('stops polling after 15 min without input and resumes on the next input', () => {
    const refresh = vi.fn();
    renderHook(() => useRefreshOnReturn(refresh));
    vi.advanceTimersByTime(IDLE_STOP_MS);
    const polled = refresh.mock.calls.length;
    expect(polled).toBeGreaterThan(0);
    vi.advanceTimersByTime(POLL_MS * 10);
    expect(refresh).toHaveBeenCalledTimes(polled); // idle: no more database traffic
    window.dispatchEvent(new Event('pointerdown'));
    expect(refresh).toHaveBeenCalledTimes(polled + 1); // fresh data on return
    vi.advanceTimersByTime(POLL_MS);
    expect(refresh).toHaveBeenCalledTimes(polled + 2); // polling again
  });

  it('does nothing when disabled and cleans up on unmount', () => {
    const refresh = vi.fn();
    const { unmount } = renderHook(() => useRefreshOnReturn(refresh, false));
    vi.advanceTimersByTime(60_000);
    expect(refresh).not.toHaveBeenCalled();
    const live = vi.fn();
    const second = renderHook(() => useRefreshOnReturn(live));
    second.unmount();
    unmount();
    vi.advanceTimersByTime(60_000);
    expect(live).not.toHaveBeenCalled();
  });
});
