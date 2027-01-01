import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useAddRow } from './useAddRow';

const row = (start?: Parameters<typeof useAddRow>[2]) =>
  renderHook(() => useAddRow(false, 'vi', start));

describe('the row that adds a product', () => {
  it('says a wrong quantity once the box is left, and writes a good one anew', () => {
    const { result } = row();
    act(() => result.current.setProductId('p'));
    act(() => result.current.setQuantityText('x'));
    expect(result.current.badQuantity).toBe(true);
    expect(result.current.saysBad).toBe(false);
    act(() => result.current.leave());
    expect(result.current.saysBad).toBe(true);
    act(() => result.current.enter());
    act(() => result.current.setQuantityText('2.5'));
    act(() => result.current.leave());
    expect(result.current.quantityText).toBe('2,5');
    expect(result.current.into([])).toEqual([{ productId: 'p', quantity: 2.5 }]);
  });

  it('takes a row up again as left, and clears it whole', () => {
    const { result } = row({ productId: 'p', productText: '', quantityText: 'x' });
    expect(result.current.saysBad).toBe(true);
    act(() => result.current.clear());
    expect(result.current).toMatchObject({
      productId: '',
      productText: '',
      quantityText: '',
      saysBad: false,
    });
  });
});
