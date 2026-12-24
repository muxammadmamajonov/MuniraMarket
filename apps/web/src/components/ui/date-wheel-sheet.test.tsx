import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/context';
import { TelegramProvider } from '@/lib/telegram';
import { clampDate, DateWheelSheet, daysInMonth, WHEEL_ROW } from './date-wheel-sheet';

describe('date wheel helpers', () => {
  it('knows month lengths, leap years included', () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2023, 2)).toBe(28);
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(daysInMonth(2026, 12)).toBe(31);
  });

  it('keeps the day inside the month and the date inside min..max', () => {
    expect(clampDate({ year: 2023, month: 2, day: 31 }, '1900-01-01', '2026-11-13')).toBe(
      '2023-02-28',
    );
    expect(clampDate({ year: 2026, month: 12, day: 1 }, '1900-01-01', '2026-11-13')).toBe(
      '2026-11-13',
    );
    expect(clampDate({ year: 1899, month: 5, day: 5 }, '1900-01-01', '2026-11-13')).toBe(
      '1900-01-01',
    );
  });
});

describe('DateWheelSheet', () => {
  function renderSheet(initial: string) {
    const onDone = vi.fn<(iso: string) => void>();
    render(
      <LocaleProvider locale="uz">
        <TelegramProvider>
          <DateWheelSheet
            open
            onClose={vi.fn()}
            title="Sana"
            initial={initial}
            min="1900-01-01"
            max="2026-11-13"
            months={Array.from({ length: 12 }, (_, i) => `oy-${String(i + 1)}`)}
            labels={{ day: 'Kun', month: 'Oy', year: 'Yil', done: 'Tayyor', close: 'Yopish' }}
            onDone={onDone}
          />
        </TelegramProvider>
      </LocaleProvider>,
    );
    const spin = (name: string, row: number) => {
      const wheel = screen.getByRole('listbox', { name });
      wheel.scrollTop = row * WHEEL_ROW;
      fireEvent.scroll(wheel);
    };
    return { onDone, spin };
  }

  it('"Done" right after a flick takes the date the wheels show, not the one before', () => {
    const { onDone, spin } = renderSheet('2000-01-01');
    spin('Yil', 90);
    spin('Kun', 14);
    fireEvent.click(screen.getByTestId('date-wheel-done'));
    expect(onDone).toHaveBeenCalledWith('1990-01-15');
  });

  it('still keeps that date possible', () => {
    const { onDone, spin } = renderSheet('2000-01-31');
    spin('Oy', 1);
    fireEvent.click(screen.getByTestId('date-wheel-done'));
    expect(onDone).toHaveBeenCalledWith('2000-02-29');
  });
});
