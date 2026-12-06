import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { RecordLines } from './RecordLines';

const headings = {
  product: 'Product',
  unit: 'Unit',
  price: 'Price',
  quantity: 'Quantity',
  amount: 'Amount',
};
const LONG = 'Jasmine tea, the long leaf kind, in the blue tin of a very long and careful name';
const lines = [
  {
    key: 'a',
    name: 'Sticky rice',
    unit: 'box',
    price: '40,000',
    quantity: '12',
    amount: '480,000',
    each: '12 box × 40,000 VND',
    sum: '480,000 VND',
  },
  {
    key: 'b',
    name: LONG,
    unit: 'tin',
    price: '65,000',
    quantity: '3',
    amount: '195,000',
    each: '3 tin × 65,000 VND',
    sum: '195,000 VND',
  },
];
const total = { label: 'Total', amount: '675,000 VND' };

describe('RecordLines', () => {
  it('on a phone draws the lines as rows in order, the name over its grey line, the total last, and no table', () => {
    atWidth('phone');
    draw(<RecordLines headings={headings} lines={lines} total={total} />);

    expect(screen.queryByRole('table')).toBeNull();
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText('Sticky rice')).toBeDefined();
    expect(within(rows[0]).getByText('12 box × 40,000 VND')).toBeDefined();
    expect(within(rows[0]).getByText('480,000 VND')).toBeDefined();
    expect(rows[2].textContent).toBe('Total675,000 VND');
    expect(within(rows[2]).getByText('Total').getAttribute('style')).toContain('font-weight');
  });

  it('on a phone gives the name’s element no truncate, no line clamp and no ellipsis (the look is the pins’ and the walk’s)', () => {
    atWidth('phone');
    draw(<RecordLines headings={headings} lines={lines} total={total} />);

    const row = screen.getAllByRole('listitem')[1];
    for (
      let el: Element | null = screen.getByText(LONG);
      el && el !== row.parentElement;
      el = el.parentElement
    ) {
      const read = `${el.getAttribute('class') ?? ''} ${el.getAttribute('style') ?? ''}`;
      expect(read).not.toMatch(/truncate|clamp|ellipsis|nowrap/i);
    }
  });

  it('from 768 draws the table under its headings with the total line last', () => {
    atWidth('wide');
    draw(<RecordLines headings={headings} lines={lines} total={total} />);

    const table = screen.getByRole('table');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((head) => head.textContent),
    ).toEqual(['Product', 'Unit', 'Price', 'Quantity', 'Amount']);
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(4);
    expect(rows[1].textContent).toContain('Sticky rice');
    expect(rows[3].textContent).toBe('Total675,000 VND');
    expect(screen.queryByRole('listitem')).toBeNull();
  });
});
