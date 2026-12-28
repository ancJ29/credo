import { describe, expect, it } from 'vitest';
import { inOrder } from './order';
import { joined } from './parts/orderFormState';

describe('inOrder', () => {
  it('puts Vietnamese words in Vietnamese order and numbers by their value', () => {
    expect(['Đặng', 'Dương', 'An'].sort(inOrder)).toEqual(['An', 'Dương', 'Đặng']);
    expect(['Phòng 10', 'Phòng 9'].sort(inOrder)).toEqual(['Phòng 9', 'Phòng 10']);
  });
});

describe('a product added to an order’s lines', () => {
  const cells = [{ of: { size: 'M' }, quantity: 3 }];

  it('takes the grid’s figures in place of what its line held, and the quantity box adds nothing to a picked line', () => {
    const lines = [
      { productId: 'P1', quantity: 2 },
      { productId: 'P2', quantity: 1 },
    ];
    const picked = joined(lines, 'P1', 3, cells);
    expect(picked).toEqual([{ productId: 'P1', quantity: 3, cells }, lines[1]]);
    expect(joined(picked, 'P1', 5)).toBe(picked);
  });
});
