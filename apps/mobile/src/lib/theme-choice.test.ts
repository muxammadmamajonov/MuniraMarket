import { expect, it } from 'vitest';
import { THEME_CHOICES, isThemeChoice } from './theme-choice';

it('knows its own choices only', () => {
  expect(THEME_CHOICES.every(isThemeChoice)).toBe(true);
  expect(isThemeChoice('blue')).toBe(false);
  expect(isThemeChoice(null)).toBe(false);
});
