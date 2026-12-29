import type { CategoryNode } from '@muniramarket/contracts';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CatalogSections } from './catalog-sections';

function node(slug: string, name: string, children: CategoryNode[] = []): CategoryNode {
  return {
    id: slug,
    slug,
    name_uz: name,
    name_ru: `${name} (ru)`,
    name_en: `${name} (en)`,
    image_url: `https://img.example.com/categories/${slug}-m1.webp`,
    sort_order: 0,
    children,
  };
}

const catalog = [
  node('demo-sut', 'Sut mahsulotlari', [node('sut', 'Sut'), node('yogurt', 'Yogurtlar')]),
  node('boshqa', 'Boshqa mahsulotlar'),
];

describe('CatalogSections', () => {
  it('shows each aisle as a section with its shelves in the colour of the aisle', () => {
    render(<CatalogSections categories={catalog} locale="uz" seeAll="Hammasi" />);
    const dairy = screen.getByRole('region', { name: 'Sut mahsulotlari' });
    const tiles = within(dairy).getAllByTestId('catalog-category');
    expect(tiles.map((tile) => tile.getAttribute('href'))).toEqual(['/uz/c/sut', '/uz/c/yogurt']);
    for (const tile of tiles) expect(tile).toHaveClass('mm-tint-sky');
    expect(tiles[0]).toHaveAccessibleName('Sut');
    expect(within(dairy).getByRole('link', { name: 'Hammasi: Sut mahsulotlari' })).toHaveAttribute(
      'href',
      '/uz/c/demo-sut',
    );
  });

  it('shows an aisle without shelves as one tile leading to it', () => {
    render(<CatalogSections categories={catalog} locale="en" seeAll="All" />);
    const other = screen.getByRole('region', { name: 'Boshqa mahsulotlar (en)' });
    expect(within(other).getAllByRole('link')).toHaveLength(1);
    expect(within(other).getByTestId('catalog-category')).toHaveAttribute('href', '/en/c/boshqa');
  });

  it('loads only the first section eagerly', () => {
    const { container } = render(
      <CatalogSections categories={catalog} locale="uz" seeAll="Hammasi" />,
    );
    const loading = [...container.querySelectorAll('img')].map((img) =>
      img.getAttribute('loading'),
    );
    expect(loading).toEqual(['eager', 'eager', 'lazy']);
  });
});
