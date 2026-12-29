import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LocaleProvider } from '@/i18n/context';
import { THEME_KEY } from '@/lib/theme-boot';
import { ThemeSetting } from './theme-setting';

afterEach(() => localStorage.clear());

describe('ThemeSetting', () => {
  it('starts on automatic and keeps the mode the customer picks', () => {
    render(
      <LocaleProvider locale="uz">
        <ThemeSetting />
      </LocaleProvider>,
    );
    expect(screen.getByRole('radiogroup', { name: 'Ko‘rinish' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Avtomatik' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Qorong‘i' }));
    expect(screen.getByRole('radio', { name: 'Qorong‘i' })).toBeChecked();
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    fireEvent.click(screen.getByRole('radio', { name: 'Avtomatik' }));
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
  });
});
