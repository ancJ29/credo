import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { LineRows } from './LineRows';

describe('LineRows', () => {
  it('draws a row a line, its grey line and its figure where it has them', () => {
    draw(
      <LineRows
        rows={[
          { key: 'a', name: 'Rice', line: 'SP001', figure: '12 kg' },
          { key: 'total', name: 'Total', figure: '945.000' },
          { key: 'b', name: 'Tea' },
        ]}
      />,
    );
    expect(screen.getByText('Rice')).not.toBeNull();
    expect(screen.getByText('SP001')).not.toBeNull();
    expect(screen.getByText('12 kg')).not.toBeNull();
    expect(screen.getByText('945.000')).not.toBeNull();
    expect(screen.getByText('Tea').parentElement?.parentElement?.childElementCount).toBe(1);
    expect(screen.getByText('Total').parentElement?.children).toHaveLength(1);
  });
});

describe('LineRows with a link for a name', () => {
  it('draws the node it is given in the name’s place', () => {
    draw(<LineRows rows={[{ key: 'a', name: <a href="/products/a">Rice</a> }]} />);

    expect(screen.getByRole('link', { name: 'Rice' }).parentElement!.tagName).toBe('P');
  });
});

describe('LineRows with picks', () => {
  it('draws a text a line under the row, and a row without them as it did', () => {
    draw(
      <LineRows
        rows={[
          { key: 'a', name: 'Shirt', figure: '30', picks: ['Black: M 10', 'White: L 20'] },
          { key: 'b', name: 'Tea', figure: '2' },
        ]}
      />,
    );
    const rowOf = (name: string) =>
      screen.getByText(name).closest('p')!.parentElement!.parentElement!;
    expect(rowOf('Shirt').dataset.picks).toBe('true');
    expect(rowOf('Shirt').lastElementChild!.textContent).toBe('Black: M 10White: L 20');
    expect(rowOf('Tea').dataset.picks).toBeUndefined();
    expect(rowOf('Tea').childElementCount).toBe(2);
  });
});
