import { fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toneFor } from '@/lib/placeholder';
import { ProductImage } from './product-image';

afterEach(() => vi.restoreAllMocks());

describe('ProductImage', () => {
  it('shows a tinted tile when there is no image', () => {
    render(<ProductImage src={null} name="Pomidor" toneKey="cat-1" />);
    expect(screen.getByTestId('no-photo')).toHaveClass(`mm-tone-${String(toneFor('cat-1'))}`);
    expect(screen.getByRole('img', { name: 'Pomidor' })).toBeInTheDocument();
  });

  it('gives products of one category the same tint, whatever their names', () => {
    render(
      <>
        <ProductImage src={null} name="Olma" toneKey="cat-7" />
        <ProductImage src={null} name="Banan" toneKey="cat-7" />
      </>,
    );
    const [first, second] = screen.getAllByTestId('no-photo');
    expect(first?.dataset['tone']).toBe(second?.dataset['tone']);
  });

  it('shows the photo when there is one', () => {
    render(<ProductImage src="https://cdn.example/olma.jpg" name="Olma" toneKey="c" />);
    expect(screen.getByRole('img', { name: 'Olma' })).toHaveAttribute(
      'src',
      'https://cdn.example/olma.jpg',
    );
    expect(screen.queryByTestId('no-photo')).not.toBeInTheDocument();
  });

  it('fades the photo in once it has loaded, then keeps it', () => {
    render(<ProductImage src="https://cdn.example/olma.jpg" name="Olma" toneKey="c" />);
    const img = screen.getByRole('img', { name: 'Olma' });
    expect(img).toHaveAttribute('data-loaded', 'false');
    expect(img).toHaveClass('opacity-0');
    fireEvent.load(img);
    expect(img).toHaveAttribute('data-loaded', 'true');
    expect(img).toHaveClass('opacity-100', 'transition-opacity');
  });

  it('lazy-loads into a fixed box so nothing shifts', () => {
    render(<ProductImage src="/products/olma.webp" name="Olma" toneKey="c" />);
    const img = screen.getByRole('img', { name: 'Olma' });
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('width', '800');
    expect(img).toHaveAttribute('height', '800');
    expect(img.parentElement).toHaveClass('mm-photo', 'aspect-square');
  });

  it('offers the 400px file of its own photos with the given sizes', () => {
    render(
      <ProductImage
        src="/products/olma.webp"
        name="Olma"
        toneKey="c"
        sizes="(min-width: 768px) 25vw, 50vw"
      />,
    );
    const img = screen.getByRole('img', { name: 'Olma' });
    expect(img).toHaveAttribute('srcset', '/products/olma-400.webp 400w, /products/olma.webp 800w');
    expect(img).toHaveAttribute('sizes', '(min-width: 768px) 25vw, 50vw');
  });

  it('shows our own cut-outs whole on the photo tile', () => {
    render(<ProductImage src="/products/olma.webp" name="Olma" toneKey="c" />);
    const img = screen.getByRole('img', { name: 'Olma' });
    expect(img).toHaveClass('object-contain');
    expect(img.parentElement).toHaveAttribute('data-cutout', 'tile');
  });

  it('lets any other photo fill its box, without the cut-out treatment', () => {
    render(<ProductImage src="https://cdn.example/olma.jpg" name="Olma" toneKey="c" bare />);
    const img = screen.getByRole('img', { name: 'Olma' });
    expect(img).toHaveClass('object-cover');
    expect(img.parentElement).not.toHaveAttribute('data-cutout');
  });

  it('can stand a cut-out straight on the parent surface', () => {
    render(<ProductImage src="/categories/sut.webp" name="Sut" toneKey="c" bare />);
    expect(screen.getByRole('img', { name: 'Sut' }).parentElement).toHaveAttribute(
      'data-cutout',
      'bare',
    );
  });

  it('falls back to the tinted tile when the photo fails to load', () => {
    render(<ProductImage src="https://cdn.example/broken.jpg" name="Olma" toneKey="c" />);
    fireEvent.error(screen.getByRole('img', { name: 'Olma' }));
    expect(screen.getByTestId('no-photo')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Olma' })).toHaveAttribute(
      'data-testid',
      'image-placeholder',
    );
  });

  it('loads the product page photo eagerly', () => {
    render(<ProductImage src="/products/olma.webp" name="Olma" toneKey="c" priority />);
    expect(screen.getByRole('img', { name: 'Olma' })).toHaveAttribute('loading', 'eager');
  });

  it('is visible in the server markup, so a photo never waits for JavaScript', () => {
    const html = renderToString(<ProductImage src="/products/olma.webp" name="Olma" toneKey="c" />);
    expect(html).toContain('data-loaded="true"');
    expect(html).toContain('opacity-100');
    expect(html).not.toContain('opacity-0');
  });

  it('shows the tile for a photo that had already failed before the page became interactive', () => {
    // The `error` event of server-rendered markup fires before React listens for it.
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(0);
    vi.spyOn(HTMLImageElement.prototype, 'currentSrc', 'get').mockReturnValue(
      'https://cdn.example/broken.jpg',
    );
    render(<ProductImage src="https://cdn.example/broken.jpg" name="Olma" toneKey="c" />);
    expect(screen.getByTestId('no-photo')).toBeInTheDocument();
  });

  it('keeps waiting for a lazy photo the browser has not started to load', () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(0);
    vi.spyOn(HTMLImageElement.prototype, 'currentSrc', 'get').mockReturnValue('');
    render(<ProductImage src="https://cdn.example/olma.jpg" name="Olma" toneKey="c" />);
    expect(screen.queryByTestId('no-photo')).toBeNull();
  });
});
