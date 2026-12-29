import { describe, expect, it } from 'vitest';
import { isoToDisplay, maskBirthDateInput, parseBirthDate, tashkentToday } from './birth-date';

const TODAY = '2026-12-29';

describe('birth date', () => {
  it('inserts the dots while typing, never after the last digit', () => {
    expect(maskBirthDateInput('09')).toBe('09');
    expect(maskBirthDateInput('0903')).toBe('09.03');
    expect(maskBirthDateInput('09032001')).toBe('09.03.2001');
    expect(maskBirthDateInput('09.03.20011')).toBe('09.03.2001');
  });

  it('reads what it shows', () => {
    expect(isoToDisplay('2001-03-09')).toBe('09.03.2001');
    expect(isoToDisplay(null)).toBe('');
    expect(parseBirthDate('09.03.2001', TODAY)).toEqual({ ok: true, iso: '2001-03-09' });
    expect(parseBirthDate('', TODAY)).toEqual({ ok: true, iso: null });
  });

  it.each([
    ['09.03', 'incomplete'],
    ['31.02.2001', 'invalid'],
    ['00.01.2001', 'invalid'],
    ['30.12.2026', 'future'],
    ['31.12.1899', 'tooOld'],
  ])('refuses %s as %s', (text, error) => {
    expect(parseBirthDate(text, TODAY)).toEqual({ ok: false, error });
  });

  it('takes the day of the shop', () => {
    expect(tashkentToday(new Date('2026-12-28T20:00:00Z'))).toBe('2026-12-29');
  });
});
