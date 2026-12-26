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
