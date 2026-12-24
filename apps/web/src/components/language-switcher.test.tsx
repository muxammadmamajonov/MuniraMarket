import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/context';
import { LanguageSwitcher } from './language-switcher';

const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/uz/cart',
  useRouter: () => ({ push: nav.push }),
}));

const session = vi.hoisted(() => ({
  status: 'anonymous' as 'authenticated' | 'anonymous',
  apiFetch: vi.fn<(path: string, init?: RequestInit) => Promise<Response>>(),
  applyUser: vi.fn(),
}));
vi.mock('@/lib/session', () => ({ useSession: () => session }));

const names = { uz: 'O‘zbekcha', ru: 'Русский', en: 'English' };

function renderSwitcher() {
  return render(
    <LocaleProvider locale="uz">
      <LanguageSwitcher locale="uz" label="Language" names={names} />
    </LocaleProvider>,
  );
}

const choose = (name: string, init: MouseEventInit = {}) =>
  fireEvent.click(screen.getByRole('link', { name }), { button: 0, ...init });

beforeEach(() => {
  session.status = 'anonymous';
  session.apiFetch.mockReset();
  session.applyUser.mockReset();
  nav.push.mockReset();
});

afterEach(() => {
  document.cookie = 'locale=; Path=/; Max-Age=0';
  window.history.replaceState(null, '', '/');
});

describe('LanguageSwitcher', () => {
  it('links to the same page in every locale and marks the current one', () => {
    renderSwitcher();

    expect(screen.getByRole('navigation', { name: 'Language' })).toBeInTheDocument();
    const uz = screen.getByRole('link', { name: names.uz });
    const ru = screen.getByRole('link', { name: names.ru });
    expect(uz).toHaveAttribute('href', '/uz/cart');
    expect(uz).toHaveAttribute('aria-current', 'true');
    expect(ru).toHaveAttribute('href', '/ru/cart');
    expect(ru).not.toHaveAttribute('aria-current');
    // Short on the bar, the full name for assistive tech.
    expect(ru).toHaveTextContent('ru');
  });

  it('stores the chosen language in the locale cookie and keeps the query', () => {
    window.history.replaceState(null, '', '/uz/cart?q=sut&page=2');
    renderSwitcher();
    choose(names.ru);
    expect(document.cookie).toContain('locale=ru');
    expect(nav.push).toHaveBeenCalledWith('/ru/cart?q=sut&page=2');
    expect(session.apiFetch).not.toHaveBeenCalled();
  });

  it('signed in: saves it to the account first, or the page would switch straight back', async () => {
    session.status = 'authenticated';
    const saved = { first_name: 'Munira', language: 'ru' };
    session.apiFetch.mockResolvedValue(Response.json({ user: saved }));
    renderSwitcher();
    choose(names.ru);
    expect(nav.push).not.toHaveBeenCalled();
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/ru/cart'));
    expect(session.apiFetch).toHaveBeenCalledWith(
      '/me/language',
      expect.objectContaining({ method: 'PUT', body: '{"language":"ru"}' }),
    );
    expect(session.applyUser).toHaveBeenCalledWith(saved);
  });

  it('signed in: English is not an account language and stays in the cookie', () => {
    session.status = 'authenticated';
    renderSwitcher();
    choose(names.en);
    expect(session.apiFetch).not.toHaveBeenCalled();
    expect(document.cookie).toContain('locale=en');
    expect(nav.push).toHaveBeenCalledWith('/en/cart');
  });

  it('stays on the page and says so when the account language could not be saved', async () => {
    session.status = 'authenticated';
    session.apiFetch.mockResolvedValue(new Response(null, { status: 503 }));
    renderSwitcher();
    choose(names.ru);
    expect(await screen.findByRole('alert')).toHaveTextContent('Tilni saqlab bo‘lmadi');
    expect(nav.push).not.toHaveBeenCalled();
    expect(document.cookie).not.toContain('locale=ru');
  });
});
