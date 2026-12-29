import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/context';
import {
  NETWORK_PROBE_MS,
  reportNetworkFailure,
  reportNetworkSuccess,
  resetNetworkStatus,
} from '@/lib/network-status';
import { OfflineBanner } from './offline-banner';

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

function renderBanner(locale: 'uz' | 'ru' = 'uz') {
  return render(
    <LocaleProvider locale={locale}>
      <OfflineBanner />
    </LocaleProvider>,
  );
}

function setOnline(value: boolean) {
  vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(value);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  router.refresh.mockReset();
  resetNetworkStatus();
});

describe('OfflineBanner', () => {
  it('is hidden while online', () => {
    renderBanner();
    expect(screen.queryByTestId('offline-banner')).toBeNull();
  });

  it('shows a localized message when the browser goes offline and hides it when back online', () => {
    renderBanner('ru');
    setOnline(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByTestId('offline-banner')).toHaveTextContent('Нет подключения к интернету');

    setOnline(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.queryByTestId('offline-banner')).toBeNull();
  });

  it('is shown at mount when the browser is already offline', () => {
    setOnline(false);
    renderBanner('uz');
    expect(screen.getByTestId('offline-banner')).toHaveTextContent('Internet aloqasi yo‘q');
  });

  it('shows after a failed fetch even if navigator.onLine is true, and clears on success', () => {
    renderBanner();
    act(() => reportNetworkFailure());
    expect(screen.getByTestId('offline-banner')).toBeInTheDocument();
    act(() => reportNetworkSuccess());
    expect(screen.queryByTestId('offline-banner')).toBeNull();
  });

  it('clears a recorded failure when the browser reports being online again', () => {
    renderBanner();
    act(() => reportNetworkFailure());
    expect(screen.getByTestId('offline-banner')).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.queryByTestId('offline-banner')).toBeNull();
  });

  it('asks the server again by itself while a failure stands, then hides and refreshes the page', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValueOnce(new TypeError('Failed to fetch'));
    fetchMock.mockResolvedValue(Response.json({ status: 'ok' }));
    vi.stubGlobal('fetch', fetchMock);
    renderBanner();
    act(() => reportNetworkFailure());

    await act(() => vi.advanceTimersByTimeAsync(NETWORK_PROBE_MS));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/health');
    expect(screen.getByTestId('offline-banner')).toBeInTheDocument();
    expect(router.refresh).not.toHaveBeenCalled();

    await act(() => vi.advanceTimersByTimeAsync(NETWORK_PROBE_MS));
    expect(screen.queryByTestId('offline-banner')).toBeNull();
    expect(router.refresh).toHaveBeenCalledTimes(1);

    // Connected again: nothing left to ask.
    await act(() => vi.advanceTimersByTimeAsync(NETWORK_PROBE_MS * 5));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not ask while the browser itself says it is offline, and stops when unmounted', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ status: 'ok' }));
    vi.stubGlobal('fetch', fetchMock);
    setOnline(false);
    const view = renderBanner();
    act(() => reportNetworkFailure());
    await act(() => vi.advanceTimersByTimeAsync(NETWORK_PROBE_MS * 3));
    expect(fetchMock).not.toHaveBeenCalled();

    setOnline(true);
    view.unmount();
    await vi.advanceTimersByTimeAsync(NETWORK_PROBE_MS * 3);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not refresh a page that was never offline', () => {
    renderBanner();
    act(() => reportNetworkSuccess());
    expect(router.refresh).not.toHaveBeenCalled();
  });
});
