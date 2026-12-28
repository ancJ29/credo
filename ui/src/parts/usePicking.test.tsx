import type { CustomField, Product } from '@credo/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { usePicking } from './usePicking';

const SIZE = {
  key: 'f1',
  label: { vi: 'Size', en: 'Size' },
  kind: 'choices',
  options: ['s', 'm'].map((value) => ({ value, label: { vi: value, en: value } })),
  inList: false,
  pickedOnOrder: true,
} as CustomField;
const shirt = { id: 'p1', code: 'SP-1', name: 'Shirt', extra: { f1: ['s', 'm'] } };
const products = [shirt] as unknown as Product[];
const line = { productId: 'p1', quantity: 2, cells: [{ of: { f1: 's' }, quantity: 2 }] };

function Probe({ clear, adds = 'p1' }: { clear: () => void; adds?: string }) {
  const picking = usePicking({
    products,
    fields: [SIZE],
    drawn: null,
    lines: [line],
    setLines: () => {},
    addRow: { productId: adds, clear },
  });
  return (
    <>
      <p>{picking.open ? 'open' : 'closed'}</p>
      <button type="button" onClick={() => picking.start('p1')}>
        start
      </button>
      <button type="button" onClick={picking.cancel}>
        cancel
      </button>
    </>
  );
}

describe('a product picked in an order’s form', () => {
  it('leaves the box that adds where the grid of a line it already has is cancelled', async () => {
    const user = userEvent.setup();
    const clear = vi.fn();
    draw(<Probe clear={clear} />);
    await user.click(screen.getByRole('button', { name: 'start' }));
    expect(screen.getByText('open')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'cancel' }));
    expect(clear).toHaveBeenCalledTimes(1);
    expect(screen.getByText('closed')).toBeTruthy();
  });

  it('keeps what the box that adds holds where the grid cancelled is another product’s', async () => {
    const user = userEvent.setup();
    const clear = vi.fn();
    draw(<Probe clear={clear} adds="p2" />);
    await user.click(screen.getByRole('button', { name: 'start' }));
    await user.click(screen.getByRole('button', { name: 'cancel' }));
    expect(clear).not.toHaveBeenCalled();
  });
});
