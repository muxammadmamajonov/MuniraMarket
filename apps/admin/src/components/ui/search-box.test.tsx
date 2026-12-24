import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLocation, useSearchParams } from '@/test-utils/navigation';
import { useUrlParams } from '@/lib/use-url-params';
import { SearchBox } from './search-box';

vi.mock('next/navigation', async () => await import('@/test-utils/navigation'));

function List() {
  const { params, replace } = useUrlParams();
  return (
    <>
      <SearchBox value={params.get('q') ?? ''} onSearch={(q) => replace({ q })} label="search" />
      <button onClick={() => replace({ status: 'active' })}>filter</button>
      <button
        onClick={() => {
          replace({ status: 'active' });
          replace({ category_id: 'c1' });
        }}
      >
        both
      </button>
      <button onClick={() => replace({ q: null, status: null })}>reset</button>
      <output>{useSearchParams().toString()}</output>
    </>
  );
}

const box = () => screen.getByRole('searchbox');
const type = (value: string) => fireEvent.change(box(), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const wait = (ms = 1000) => act(() => vi.advanceTimersByTime(ms));
const query = () => screen.getByRole('status').textContent;

beforeEach(() => {
  setLocation('/ru/products');
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe('SearchBox', () => {
  it('searches after a pause, and at once on Enter', () => {
    render(<List />);
    type('ko');
    wait(200);
    type('kola ');
    wait(200);
    expect(query()).toBe('');
    wait();
    expect(query()).toBe('q=kola');
    type('suv');
    fireEvent.submit(box());
    expect(query()).toBe('q=suv');
  });

  it('keeps a filter chosen while the typed text was still waiting', () => {
    render(<List />);
    type('kola');
    click('filter');
    wait();
    expect(query()).toBe('status=active&q=kola');
  });

  it('keeps both of two changes made at once', () => {
    render(<List />);
    click('both');
    expect(query()).toBe('status=active&category_id=c1');
  });

  it('does not bring a search back after a reset', () => {
    setLocation('/ru/products?q=kola&status=active');
    render(<List />);
    type('kola 1');
    click('reset');
    wait();
    expect(box()).toHaveValue('');
    expect(query()).toBe('');
  });

  it('takes no height of its own from a column (its width is not a flex basis)', () => {
    render(<List />);
    expect(screen.getByRole('search').className).not.toMatch(/basis-|flex-1/);
  });
});
