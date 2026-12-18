import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { OrderPath, type PathStep } from './OrderPath';

const words = { passed: 'Đã qua', ahead: 'Chưa tới' };
const steps: PathStep[] = [
  { key: 'draft', word: 'Nháp', at: 'passed' },
  { key: 'confirmed', word: 'Đã xác nhận', at: 'here', note: 'Đang giao' },
  { key: 'fulfilled', word: 'Đã giao hàng', at: 'ahead' },
];

describe('OrderPath', () => {
  it('orders-round#next-step: draws each step in order, marks the one the record is at as the current step and says the others’ state to a reader of the screen', () => {
    draw(<OrderPath label="Các bước của đơn" steps={steps} words={words} />);

    const group = screen.getByRole('group', { name: 'Các bước của đơn' });
    const items = within(group).getAllByRole('listitem');
    expect(items.map((one) => one.getAttribute('data-at'))).toEqual(['passed', 'here', 'ahead']);
    expect(items.map((one) => one.getAttribute('aria-current'))).toEqual([null, 'step', null]);
    expect(items[0].textContent).toBe('NhápĐã qua');
    expect(items[2].textContent).toBe('Đã giao hàngChưa tới');
  });

  it('orders-round#next-step: says the company’s word under the step the record stands at, and under no other', () => {
    draw(<OrderPath label="Các bước của đơn" steps={steps} words={words} />);

    expect(within(screen.getAllByRole('listitem')[1]).getByText('Đang giao')).toBeTruthy();
    expect(screen.getAllByText('Đang giao')).toHaveLength(1);
  });

  it('orders-round#next-step: draws nothing for a record with no steps', () => {
    draw(<OrderPath label="Các bước của đơn" steps={[]} words={words} />);
    expect(screen.queryByRole('group')).toBeNull();
    expect(screen.queryByText('Các bước của đơn')).toBeNull();
  });
});
