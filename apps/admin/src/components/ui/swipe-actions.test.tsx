import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { SwipeActions } from './swipe-actions';

function Row({ onSelect }: { onSelect: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <SwipeActions
      open={open}
      onOpenChange={setOpen}
      actions={[{ label: 'Delete', accessibleName: 'Delete: Milk', tone: 'danger', onSelect }]}
    >
      <p>Milk</p>
    </SwipeActions>
  );
}

describe('SwipeActions', () => {
  it('paints the actions only while the row is open, but keeps them reachable by keyboard', () => {
    const onSelect = vi.fn();
    render(<Row onSelect={onSelect} />);
    const layer = screen.getByTestId('swipe-actions');
    // At rest the coloured layer would shine through the list's rounded corners.
    expect(layer).toHaveClass('opacity-0');
    expect(layer.style.opacity).toBe('');

    const action = screen.getByRole('button', { name: 'Delete: Milk' });
    fireEvent.focus(action);
    expect(screen.getByTestId('swipe-row')).toHaveAttribute('data-open', 'true');
    expect(layer.style.opacity).toBe('1');

    fireEvent.click(action);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(layer.style.opacity).toBe('');
  });
});
