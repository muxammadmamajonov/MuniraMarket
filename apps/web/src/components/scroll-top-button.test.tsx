import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/context';
import { ScrollTopButton } from './scroll-top-button';

function scrollTo(y: number) {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y });
  act(() => {
    window.dispatchEvent(new Event('scroll'));
  });
}

function prefersReducedMotion(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn(() => ({ matches }) as MediaQueryList),
  });
}

afterEach(() => {
  scrollTo(0);
  vi.restoreAllMocks();
});

describe('ScrollTopButton', () => {
  it('appears only after scrolling well down, and scrolls back to the top', () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    prefersReducedMotion(false);
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    render(
      <LocaleProvider locale="uz">
        <ScrollTopButton />
      </LocaleProvider>,
    );
    expect(screen.queryByTestId('scroll-top')).not.toBeInTheDocument();

    scrollTo(1000);
    expect(screen.queryByTestId('scroll-top')).not.toBeInTheDocument();

    scrollTo(1500);
    fireEvent.click(screen.getByRole('button', { name: 'Yuqoriga' }));
    expect(scroll).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });

    scrollTo(100);
    expect(screen.queryByTestId('scroll-top')).not.toBeInTheDocument();
  });

  it('jumps without animation when reduced motion is asked for', () => {
    prefersReducedMotion(true);
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    render(
      <LocaleProvider locale="en">
        <ScrollTopButton />
      </LocaleProvider>,
    );
    scrollTo(5000);
    fireEvent.click(screen.getByRole('button', { name: 'Back to top' }));
    expect(scroll).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
  });
});
