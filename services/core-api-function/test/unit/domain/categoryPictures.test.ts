import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { SYNC_CATEGORIES } from '../../../src/domain/yesposCatalog.ts';

const PUBLIC = fileURLToPath(new URL('../../../../../apps/web/public/', import.meta.url));

it('has a picture in both sizes for every category the sync creates', () => {
  const missing = SYNC_CATEGORIES.flatMap(({ slug }) => [
    `categories/${slug}.webp`,
    `categories/${slug}-400.webp`,
  ]).filter((file) => !existsSync(PUBLIC + file));
  expect(missing).toEqual([]);
});
