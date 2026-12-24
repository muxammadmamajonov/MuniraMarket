import { describe, expect, it } from 'vitest';
import {
  cleanName,
  displayName,
  GENERIC_CLASSCODE,
  hsHeading,
  isPresentableName,
  isRestricted,
  latinKey,
  looksRestricted,
  slugFor,
  unitFor,
  wholeStock,
} from '../../../src/domain/yesposCatalog.ts';
import { categoryFor } from '../../../src/domain/yesposCategories.ts';

describe('names', () => {
  it('cleans what cashiers typed', () => {
    expect(cleanName('  COCA​-COLA \t Zero\n0.5 л ')).toBe('COCA -COLA Zero 0.5 л');
    expect(cleanName('я'.repeat(300))).toHaveLength(255);
  });

  it('reads Cyrillic, Latin and apostrophes as one key', () => {
    expect(latinKey('Қатиқ «Добрый» 1Л')).toBe('qatiq dobriy 1l');
    expect(latinKey('Yong‘oq')).toBe(latinKey("YONG'OQ"));
  });

  it.each([
    ['4780040110261', false],
    ['12 л', false],
    ['NON', true],
    ['Чай', true],
  ])('%s presentable: %s', (name, expected) => {
    expect(isPresentableName(name)).toBe(expected);
  });

  it('writes till names the way a customer reads them', () => {
    expect(displayName('COCA-COLA Zero 0.5 л', 'uz')).toBe('Coca-Cola Zero 0,5 l');
    expect(displayName('COCA-COLA Zero 0.5 л', 'ru')).toBe('Coca-Cola Zero 0,5 л');
    expect(displayName('ШОКОЛАД ALPEN GOLD 85ГР', 'uz')).toBe('Shokolad Alpen Gold 85 g');
    expect(displayName('ШОКОЛАД ALPEN GOLD 85ГР', 'ru')).toBe('Шоколад Alpen Gold 85 г');
    expect(displayName('Қўзиқорин кг', 'uz')).toBe('Qo‘ziqorin');
    expect(displayName('SHAKAR KG', 'ru')).toBe('Shakar');
    expect(displayName('TUC original 100GR', 'uz')).toBe('TUC original 100 g');
    expect(displayName('choy 25 sht', 'uz')).toBe('Choy 25 dona');
    expect(displayName('Ariel 3 кг', 'uz')).toBe('Ariel 3 kg');
    expect(displayName('KG', 'uz')).toBe('KG');
  });

  it('builds slugs that are unique through the id and fit the column', () => {
    expect(slugFor('Adrenaline Rush 0,449 л', 2)).toBe('adrenaline-rush-0-449-l-yp2');
    expect(slugFor('???', 5)).toBe('yp5');
    expect(slugFor('щ'.repeat(255), 2_147_483_647).length).toBeLessThanOrEqual(160);
  });
});

describe('unit and stock', () => {
  it.each([
    ['SHAKAR KG', 10, 'kg'],
    ['Ariel 3 кг', 10, 'piece'],
    ['Makfa 2 KG', 1.5, 'piece'],
    ['OLMA QIZIL', 3.4, 'kg'],
    ['NON', 4, 'piece'],
  ])('%s with stock %d is sold by %s', (name, stock, unit) => {
    expect(unitFor(name, stock)).toBe(unit);
  });

  it.each([
    [-3, 0],
    [0.9, 0],
    [2.9999999, 3],
    [7.5, 7],
    [1e12, 1_000_000],
  ])('%d on the shelf sells as %d', (stock, whole) => {
    expect(wholeStock(stock)).toBe(whole);
  });
});

describe('tax codes', () => {
  it('reads the HS heading, not the catch-all', () => {
    expect(hsHeading('02202001001000000')).toBe('2202');
    expect(hsHeading(GENERIC_CLASSCODE)).toBeNull();
    expect(hsHeading('123')).toBeNull();
    expect(hsHeading(null)).toBeNull();
  });

  it('restricts alcohol and tobacco only', () => {
    expect(isRestricted('02203001001000000')).toBe(true);
    expect(isRestricted('02402001001000000')).toBe(true);
    expect(isRestricted('02202001001000000')).toBe(false);
    expect(isRestricted('02209001001000000')).toBe(false);
  });
});

describe('looksRestricted', () => {
  it.each([
    'ПИВО Балтика 0.5',
    'Sarbast 0.5 l',
    'Водка Чистая 0.7',
    'AROQ 0,5',
    'Вино красное сухое',
    'Коньяк 5*',
    'Whisky 0.7',
    'Шампанское',
    'Ликёр кофейный',
    'Сигареты Esse',
    'Marlboro gold',
    'Tamaki',
    'Насвай',
  ])('%s', (name) => {
    expect(looksRestricted(name)).toBe(true);
  });

  it.each([
    'Виноград кишмиш',
    'Уксус винный 0.5',
    'Uksus vino 6%',
    'Whiskas говядина',
    'Кукуруза к пиву',
    'Цыплёнок табака',
    'Шампунь Clear',
    'Шампиньоны',
    'Ромашка',
    'Tonik 1 l',
    'Арахис',
    'Djinn chips',
    'Sharbat',
    'Coca-Cola 0,5 l',
    'Ichimlik alkogolsiz',
  ])('not %s', (name) => {
    expect(looksRestricted(name)).toBe(false);
  });
});

describe('categoryFor', () => {
  it.each([
    ['COCA-COLA Zero 0.5 л', null, 'demo-ichimliklar'],
    ['Доширак, лапша быстрого приготовления, говядина, 90 г', null, 'demo-bakaleya'],
    ['Colgate Прополис отбеливающая 100 мл', null, 'uy-gigiyena'],
    ['Золотая Семечка подсолнечное масло 1,8мл', null, 'demo-yog-ziravor'],
    ['Huggies Elite Soft 5 Подгузники', null, 'bolalar'],
    ['Pringles Sour Cream & Onion', null, 'gazaklar'],
    ['OLMA QIZIL KG', null, 'demo-mevalar-sabzavotlar'],
    ['SHAKAR KG', GENERIC_CLASSCODE, 'demo-bakaleya'],
    ['qwerty', null, 'boshqa'],
    // The tax code decides when the name says nothing.
    ['qwerty', '00406001001000000', 'demo-sut'],
  ])('%s (%s) -> %s', (name, classcode, category) => {
    expect(categoryFor(name, classcode)).toBe(category);
  });
});
