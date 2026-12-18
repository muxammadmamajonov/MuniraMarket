import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SYNC_CATEGORIES } from '../../../src/domain/yesposCatalog.ts';
import { KIND_PHOTOS, kindPhotoFor } from '../../../src/domain/yesposImages.ts';

const PUBLIC = fileURLToPath(new URL('../../../../../apps/web/public/', import.meta.url));

describe('kindPhotoFor', () => {
  it('reads the kind from the name in any spelling', () => {
    expect(kindPhotoFor('Шампунь Head&Shoulders 400мл')).toBe('/products/shampun.webp');
    expect(kindPhotoFor('COCA COLA 1.5 L')).toBe('/products/kola.webp');
    expect(kindPhotoFor('Тухум 10 дона')).toBe('/products/tuxum-ill.webp');
  });

  it('puts the product before its flavour', () => {
    expect(kindPhotoFor('ORBIT qulupnay')).toBe('/products/saqich.webp');
    expect(kindPhotoFor('MEVA NABOR')).toBe('/products/oyinchoq.webp');
  });

  it('is null when nothing matches', () => {
    expect(kindPhotoFor('QWERTY 123')).toBeNull();
  });

  it('is null for a kind without a drawing, not the next rule that happens to match', () => {
    expect(kindPhotoFor('Анор кг')).toBeNull();
    expect(kindPhotoFor('Dragon fruit dona')).toBeNull();
  });

  it('never returns a stock photo: only drawings or nothing', () => {
    expect(kindPhotoFor('Олма кг')).toBe('/products/olma-ill.webp');
    expect(kindPhotoFor('Сут 1л')).toBe('/products/sut-ill.webp');
  });
});

describe('picture files', () => {
  it('exist in both sizes for every rule and every category the sync creates', () => {
    const paths = [
      ...KIND_PHOTOS.map((file) => `products/${file}`),
      ...SYNC_CATEGORIES.map(({ slug }) => `categories/${slug}`),
    ];
    const missing = paths
      .flatMap((path) => [`${path}.webp`, `${path}-400.webp`])
      .filter((file) => !existsSync(PUBLIC + file));
    expect(missing).toEqual([]);
  });
});
