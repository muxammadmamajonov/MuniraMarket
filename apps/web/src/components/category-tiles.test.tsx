import type { CategoryNode } from '@muniramarket/contracts';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CategoryTiles } from './category-tiles';

function node(id: string, slug: string, name: string): CategoryNode {
  return {
    id,
    slug,
    name_uz: name,
    name_ru: name,
    name_en: `${name} (en)`,
    image_url: null,
    sort_order: 0,
    children: [],
  };
}

const many = Array.from({ length: 10 }, (_, n) => node(`c${n}`, `bolim-${n}`, `Bo‘lim ${n}`));
const all = { href: '/uz/catalog', label: 'Hammasi' };

describe('CategoryTiles', () => {
  it('links every category from a tile in the tint of its aisle', () => {
    render(
      <CategoryTiles
        categories={[node('a', 'demo-mevalar', 'Mevalar'), node('b', 'demo-sut', 'Sut')]}
        locale="uz"
        label="Katalog"
      />,
    );
    const [fruit, dairy] = screen.getAllByTestId('catalog-category');
    expect(fruit).toHaveAttribute('href', '/uz/c/demo-mevalar');
    expect(fruit).toHaveClass('mm-tint-leaf');
    expect(dairy).toHaveClass('mm-tint-sky');
  });

  it('uses the English name in the English storefront', () => {
    render(<CategoryTiles categories={[node('b', 'demo-sut', 'Sut')]} locale="en" label="All" />);
    expect(screen.getByRole('link', { name: 'Sut (en)' })).toHaveAttribute(
      'href',
      '/en/c/demo-sut',
    );
  });

  it('hides the tiles past the phone limit on phones only, and offers the whole catalog', () => {
    render(
      <CategoryTiles
        categories={many}
        locale="uz"
        label="Kategoriyalar"
        phoneLimit={8}
        all={all}
      />,
    );
    const items = screen.getAllByTestId('catalog-category').map((tile) => tile.closest('li'));
    expect(items).toHaveLength(10);
    expect(items[7]).not.toHaveClass('max-md:hidden');
    expect(items[8]).toHaveClass('max-md:hidden');
    const more = screen.getByRole('link', { name: 'Hammasi: Kategoriyalar' });
    expect(more).toHaveAttribute('href', '/uz/catalog');
    expect(more.closest('li')).toHaveClass('md:hidden');
  });

  it('has no extra tile when everything already fits', () => {
    render(
      <CategoryTiles
        categories={many.slice(0, 8)}
        locale="uz"
        label="Kategoriyalar"
        phoneLimit={8}
        all={all}
      />,
    );
    expect(screen.queryByTestId('catalog-all')).not.toBeInTheDocument();
  });

  it('puts the category picture in the corner when there is one, the line icon otherwise', () => {
    render(
      <CategoryTiles
        categories={[
          { ...node('a', 'demo-mevalar', 'Mevalar'), image_url: '/categories/mevalar.webp' },
          node('b', 'demo-non', 'Non'),
        ]}
        locale="uz"
        label="Katalog"
      />,
    );
    const [withPhoto, withIcon] = screen.getAllByTestId('catalog-category');
    expect(withPhoto?.querySelector('img')).toHaveAttribute(
      'srcset',
      '/categories/mevalar-400.webp 400w, /categories/mevalar.webp 800w',
    );
    expect(withPhoto).toHaveAccessibleName('Mevalar');
    expect(withIcon?.querySelector('img')).toBeNull();
    expect(withIcon?.querySelector('svg')).not.toBeNull();
  });
});
