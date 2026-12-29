import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/context';
import { LocaleSync } from './locale-sync';

const nav = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/uz/search',
  useRouter: () => ({ replace: nav.replace }),
}));
vi.mock('@/lib/session', () => ({
  useSession: () => ({ status: 'authenticated', user: { language: 'ru' } }),
}));

afterEach(() => {
  document.cookie = 'locale=; Path=/; Max-Age=0';
  window.history.replaceState(null, '', '/');
});

describe('LocaleSync', () => {
  it('moves to the account language without losing the query', () => {
    window.history.replaceState(null, '', '/uz/search?q=sut');
    render(
      <LocaleProvider locale="uz">
        <LocaleSync />
      </LocaleProvider>,
    );
    expect(nav.replace).toHaveBeenCalledWith('/ru/search?q=sut');
  });
});
