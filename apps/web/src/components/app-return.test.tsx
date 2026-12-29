import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/context';
import { AppReturn } from './app-return';

const mocks = vi.hoisted(() => ({
  search: '',
  navigateTo: vi.fn<(url: string) => void>(),
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(mocks.search),
}));
vi.mock('@/lib/auth/navigate', () => ({ navigateTo: mocks.navigateTo }));

const STATE = 'S'.repeat(43);

function renderPage(search: string) {
  mocks.search = search;
  return render(
    <LocaleProvider locale="uz">
      <AppReturn />
    </LocaleProvider>,
  );
}

beforeEach(() => mocks.navigateTo.mockReset());

describe('AppReturn (end of a sign-in started in the mobile app)', () => {
  it('opens the app with the code and offers a button', () => {
    window.history.replaceState(null, '', `/uz/auth/app?state=${STATE}&code=abc%2B1`);
    renderPage(`state=${STATE}&code=abc%2B1&next=https://evil.example`);
    // The code does not stay in the address bar or the history.
    expect(window.location.href).toMatch(/\/uz\/auth\/app$/);
    const url = `muniramarket://auth/telegram?state=${STATE}&code=abc%2B1`;
    expect(mocks.navigateTo).toHaveBeenCalledExactlyOnceWith(url);
    expect(screen.getByRole('link', { name: 'Ilovani ochish' })).toHaveAttribute('href', url);
  });

  it('tells the app when the sign-in was cancelled', () => {
    renderPage(`state=${STATE}&status=cancelled`);
    expect(mocks.navigateTo).toHaveBeenCalledExactlyOnceWith(
      `muniramarket://auth/telegram?state=${STATE}&status=cancelled`,
    );
  });

  it.each(['', 'state=short&code=c'])('does nothing without a sign-in (%j)', (search) => {
    renderPage(search);
    expect(mocks.navigateTo).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Bosh sahifaga qaytish' })).toHaveAttribute(
      'href',
      '/uz',
    );
  });
});
