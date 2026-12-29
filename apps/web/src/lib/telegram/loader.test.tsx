import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TELEGRAM_LOADER, isTelegramPending } from './loader';
import { TelegramProvider, useTelegram } from './provider';
import { installWebApp, makeWebApp, uninstallWebApp } from './test-helpers';
import { TELEGRAM_WEB_APP_SCRIPT_URL } from './webapp';

const telegramScript = () =>
  document.head.querySelector<HTMLScriptElement>(`script[src="${TELEGRAM_WEB_APP_SCRIPT_URL}"]`);

function runLoader() {
  // jsdom does not fetch scripts, so the test decides when (and how) loading ends.
  new Function(TELEGRAM_LOADER)();
}

function Probe() {
  const telegram = useTelegram();
  if (telegram.kind === 'telegram') return <p data-testid="probe">telegram</p>;
  return <p data-testid="probe">{telegram.pending === true ? 'pending' : 'browser'}</p>;
}

const probe = () => screen.getByTestId('probe').textContent;

function renderProbe() {
  render(
    <TelegramProvider>
      <Probe />
    </TelegramProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  telegramScript()?.remove();
  uninstallWebApp();
  delete window.__mmTelegram;
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/uz');
});

describe('the Telegram script loader', () => {
  it('asks Telegram for nothing in a plain browser', () => {
    // What the script itself leaves behind when it once ran in a plain browser.
    window.sessionStorage.setItem('__telegram__initParams', '{}');
    runLoader();
    expect(telegramScript()).toBeNull();
    expect(isTelegramPending()).toBe(false);
  });

  it('loads the script when the page is launched by Telegram', () => {
    window.history.replaceState(null, '', '/uz#tgWebAppData=signed&tgWebAppVersion=8.0');
    runLoader();
    expect(telegramScript()).not.toBeNull();
    renderProbe();
    expect(probe()).toBe('pending');

    installWebApp(makeWebApp({ initData: 'signed' }));
    act(() => telegramScript()?.dispatchEvent(new Event('load')));
    expect(probe()).toBe('telegram');
  });

  it('loads it on later pages of the same Mini App, whose address has no launch parameters', () => {
    window.sessionStorage.setItem('__telegram__initParams', '{"tgWebAppData":"signed"}');
    runLoader();
    expect(telegramScript()).not.toBeNull();
  });

  it.each(['error', 'timeout'])('goes on as a browser after an %s', (how) => {
    window.history.replaceState(null, '', '/uz#tgWebAppData=signed');
    runLoader();
    renderProbe();
    act(() => {
      if (how === 'error') telegramScript()?.dispatchEvent(new Event('error'));
      else vi.advanceTimersByTime(8000);
    });
    expect(probe()).toBe('browser');
  });

  it('still becomes a Mini App when the script arrives after the time limit', () => {
    window.history.replaceState(null, '', '/uz#tgWebAppData=signed');
    runLoader();
    renderProbe();
    act(() => vi.advanceTimersByTime(8000));
    installWebApp(makeWebApp({ initData: 'signed' }));
    act(() => telegramScript()?.dispatchEvent(new Event('load')));
    expect(probe()).toBe('telegram');
  });
});
