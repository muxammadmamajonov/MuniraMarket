import { describe, expect, it } from 'vitest';
import { localizedDescription, localizedName } from './localize';

const apple = { name_uz: 'Olma', name_ru: 'Яблоко' };

describe('localizedName', () => {
  it('picks the name in the app language', () => {
    expect(localizedName(apple, 'uz')).toBe('Olma');
    expect(localizedName(apple, 'ru')).toBe('Яблоко');
    expect(localizedName({ ...apple, name_en: 'Apple' }, 'en')).toBe('Apple');
  });

  it('falls back to Uzbek, then Russian, for English when name_en is missing or blank', () => {
    expect(localizedName(apple, 'en')).toBe('Olma');
    expect(localizedName({ ...apple, name_en: '   ' }, 'en')).toBe('Olma');
    expect(localizedName({ ...apple, name_uz: '', name_en: null }, 'en')).toBe('Яблоко');
  });

  it('falls back between Uzbek and Russian when one is blank', () => {
    expect(localizedName({ ...apple, name_ru: ' ' }, 'ru')).toBe('Olma');
    expect(localizedName({ ...apple, name_uz: '' }, 'uz')).toBe('Яблоко');
  });

  it('returns an empty string when every name is blank', () => {
    expect(localizedName({ name_uz: '', name_ru: '' }, 'uz')).toBe('');
  });
});

describe('localizedDescription', () => {
  it('uses the app language with fallbacks and null when there is no text', () => {
    const item = { description_uz: 'Shirin', description_ru: null };
    expect(localizedDescription(item, 'uz')).toBe('Shirin');
    expect(localizedDescription(item, 'ru')).toBe('Shirin');
    expect(localizedDescription({ description_uz: ' ', description_ru: null }, 'uz')).toBeNull();
  });
});
