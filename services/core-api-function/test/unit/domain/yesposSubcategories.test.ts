import { describe, expect, it } from 'vitest';
import type { TargetCategory } from '../../../src/domain/yesposCatalog.ts';
import { SHELF_SLUGS, shelfFor } from '../../../src/domain/yesposSubcategories.ts';

describe('shelfFor', () => {
  it.each<[TargetCategory, string, string | null]>([
    ['demo-mevalar-sabzavotlar', 'Помидоры розовые', 'demo-sabzavotlar'],
    ['demo-mevalar-sabzavotlar', 'Olma', 'demo-mevalar'],
    ['demo-sut', 'Йогурт Fruttis 5% клубника', 'yogurt'],
    ['demo-sut', 'Масло President кислосливочное', 'sariyog-margarin'],
    ['demo-ichimliklar', 'Pepsi пэт бутилка 1 л', 'gazli-ichimlik'],
    ['demo-ichimliklar', 'Сочная долина Олма Тетра Пак 1 л', 'demo-sharbatlar'],
    ['uy-gigiyena', 'Детская зубная щётка Fruits Bonna', 'ogiz-parvarishi'],
    ['demo-uy-rozgor', 'Средство для мытья посуды Fairy', 'idish-yuvish'],
    ['bolalar', 'Игрушечный набор фруктов для нарезки', 'oyinchoqlar'],
    ['boshqa', 'Yozo', null],
    ['demo-choy-shirinlik', 'Basok', null],
  ])('%s: %s -> %s', (aisle, name, shelf) => {
    expect(shelfFor(aisle, name)).toBe(shelf);
  });

  it('goes by what the name begins with, not by a flavour named later', () => {
    expect(shelfFor('demo-choy-shirinlik', 'Вафли Яшкино с клубничным джемом')).toBe('vafli');
    expect(shelfFor('demo-choy-shirinlik', 'Печенье Milka с какао')).toBe('pechenye');
  });

  it('keeps every shelf slug in one aisle only', () => {
    const slugs = [...SHELF_SLUGS.values()].flat();
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
