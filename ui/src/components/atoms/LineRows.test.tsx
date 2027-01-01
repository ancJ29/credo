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

describe('LineRows with none of what it may also hold', () => {
  it('draws the markup it drew before: no end, no line under the picks, no row for more or a total', () => {
    const rows = [
      { key: 'a', name: 'Rice', line: 'SP001', figure: '12 kg' },
      { key: 'b', name: 'Tea' },
    ];
    const { container } = draw(<LineRows rows={rows} />);
    const list = container.querySelector('.mantine-Stack-root')!;
    const [rice, tea] = [...list.children];
    const shape = (node: Element): string =>
      `${node.tagName}${node.childElementCount ? `(${[...node.children].map(shape).join(',')})` : ''}`;
    expect(shape(rice)).toBe('DIV(DIV(P,P),P)');
    expect(shape(tea)).toBe('DIV(DIV(P))');
    expect(list.childElementCount).toBe(2);
  });
});

describe('LineRows with notes, acts, more rows and a total', () => {
  it('says each where it stands: the note under the grey line, the act under the figure, more over the total', () => {
    draw(
      <LineRows
        rows={[
          {
            key: 'a',
            name: 'Rice',
            figure: '2',
            note: 'Price moved',
            after: 'Delivered 1/2',
            end: <button type="button">Remove</button>,
          },
        ]}
        more={<button type="button">Show more</button>}
        total={{ name: 'Total', figure: '945' }}
      />,
    );
    expect(screen.getByText('Price moved').getAttribute('style')).toContain('warning-text');
    expect(screen.getByRole('button', { name: 'Remove' }).parentElement!.textContent).toBe(
      '2Remove',
    );
    const text = document.body.textContent;
    expect(text.indexOf('Show more')).toBeGreaterThan(text.indexOf('Delivered 1/2'));
    expect(text.indexOf('Total')).toBeGreaterThan(text.indexOf('Show more'));
  });

  it('puts the note under its picks at the end, and draws a table of picks with its heads', () => {
    draw(
      <LineRows
        rows={[
          {
            key: 'a',
            name: 'Shirt',
            picks: {
              columns: ['M'],
              rows: [{ name: 'Black', figures: [3], total: 3 }],
              totalled: false,
            },
            after: 'Delivered 1/3',
          },
        ]}
      />,
    );
    expect(screen.getByRole('table').parentElement!.nextElementSibling!.textContent).toBe('Delivered 1/3');
  });
});
