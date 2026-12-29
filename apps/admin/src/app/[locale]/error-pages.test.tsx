import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/context';
import ErrorPage from './error';
import NotFound from './not-found';
import UnknownPage from './[...rest]/page';

const mocks = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));

beforeEach(() => {
  mocks.refresh.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

function wrap(ui: React.ReactElement, locale: 'uz' | 'ru' = 'ru') {
  return render(<LocaleProvider locale={locale}>{ui}</LocaleProvider>);
}

describe('admin error boundary', () => {
  it('shows a generic message, the digest as support code and retries', () => {
    const reset = vi.fn();
    const error = Object.assign(new Error('secret db detail'), { digest: 'abc123' });
    wrap(<ErrorPage error={error} reset={reset} />);

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByText(/secret db detail/)).toBeNull();
    expect(screen.getByTestId('support-code').textContent).toContain('abc123');

    fireEvent.click(screen.getByTestId('auth-retry'));
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('works without a digest', () => {
    wrap(<ErrorPage error={new Error('x')} reset={vi.fn()} />, 'uz');
    expect(screen.queryByTestId('support-code')).toBeNull();
  });
});

describe('admin not-found page', () => {
  it('links back to the locale home page', () => {
    wrap(<NotFound />, 'uz');
    expect(screen.getByRole('link').getAttribute('href')).toBe('/uz');
  });

  it('answers every unknown path under a locale', () => {
    expect(() => UnknownPage()).toThrow('NEXT_NOT_FOUND');
  });
});
