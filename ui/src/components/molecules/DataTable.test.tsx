import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { TOKENS, WEIGHTS } from '../../design-system/tokens';
import { ColumnMenu } from './ColumnMenu';
import { leastWidth } from '../atoms/columnWidths';
import { DataTable } from './DataTable';

const columns = [{ heading: 'Product' }, { heading: 'Quantity', number: true }];
const rows = [
  { key: 'rice', cells: ['Sticky rice', 12] },
  { key: 'tea', cells: ['Jasmine tea', 3] },
];

/** The path the router is at. */
function Here() {
  return <p data-testid="here">{useLocation().pathname}</p>;
}

describe('DataTable', () => {
  it('231 case 6: a number column and the total sit at the right, and every row lights under the pointer', () => {
    draw(<DataTable columns={columns} rows={rows} total={['Total', 15]} />);

    const sideOf = (element: HTMLElement) => element.style.textAlign;
    expect(sideOf(screen.getByRole('columnheader', { name: 'Product' }))).toBe('');
    expect(sideOf(screen.getByRole('columnheader', { name: 'Quantity' }))).toBe('right');
    for (const [text, side] of [
      ['Sticky rice', ''],
      ['12', 'right'],
      ['Jasmine tea', ''],
      ['3', 'right'],
      ['Total', ''],
      ['15', 'right'],
    ]) {
      expect(sideOf(screen.getByRole('cell', { name: text })), text).toBe(side);
    }
    const totalRow = screen.getByRole('cell', { name: 'Total' }).closest('tr')!;
    expect(totalRow.style.fontWeight).toBe(String(WEIGHTS.emphasis));
    expect(totalRow.closest('tfoot')).not.toBeNull();
    expect(within(screen.getAllByRole('rowgroup')[1]).getAllByRole('row')).toHaveLength(2);

    const table = screen.getByRole('table');
    for (const name of ['Sticky rice', 'Jasmine tea']) {
      expect(
        screen.getByRole('cell', { name }).closest('tr')!.hasAttribute('data-hover'),
        name,
      ).toBe(true);
    }
    expect(table.getAttribute('style')).toContain(TOKENS.rowHover);
    expect(table.closest('[style*="--table-min-width"]')).not.toBeNull();
  });

  it('231 case 6: with no total it draws no total line', () => {
    draw(<DataTable columns={columns} rows={rows} />);

    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(document.querySelector('tfoot')).toBeNull();
  });

  it('a one-line column keeps its heading and its cells on one line, and the others may wrap', () => {
    draw(
      <DataTable
        columns={[{ heading: 'Name' }, { heading: 'Phone', oneLine: true }]}
        rows={[{ key: 'an', cells: ['An Nguyen', '0903 111 001'] }]}
      />,
    );

    expect(screen.getByRole('columnheader', { name: 'Phone' }).style.whiteSpace).toBe('nowrap');
    expect(screen.getByRole('cell', { name: '0903 111 001' }).style.whiteSpace).toBe('nowrap');
    expect(screen.getByRole('columnheader', { name: 'Name' }).style.whiteSpace).toBe('');
    expect(screen.getByRole('cell', { name: 'An Nguyen' }).style.whiteSpace).toBe('');
  });

  it('231 case 6: a name that is a link in a cell opens its page', async () => {
    draw(
      <>
        <DataTable
          columns={[{ heading: 'Name' }]}
          rows={[{ key: 'an', cells: [<Link to="/customers/1">An Nguyen</Link>] }]}
        />
        <Here />
      </>,
    );

    expect(screen.getByTestId('here').textContent).toBe('/settings');
    await userEvent.setup().click(screen.getByRole('link', { name: 'An Nguyen' }));
    expect(screen.getByTestId('here').textContent).toBe('/customers/1');
  });

  it('9: a column’s control follows the last word of its heading, and each part of the heading between “ · ” stays whole on one line', () => {
    draw(
      <DataTable
        columns={[
          { heading: 'Department · Position', control: <button>menu-1</button> },
          { heading: 'Contract', control: <button>menu-2</button> },
          { heading: 'Phone' },
        ]}
        rows={[{ key: 'a', cells: ['x', 'y', 'z'] }]}
      />,
    );

    const heads = screen.getAllByRole('columnheader');
    expect(heads.map((head) => head.textContent?.trim())).toEqual([
      'Department · Positionmenu-1',
      'Contractmenu-2',
      'Phone',
    ]);
    // the parts, each on one line, and the control inside the last of them
    const parts = [...heads[0].querySelectorAll<HTMLElement>(':scope > span')];
    expect(parts.map((part) => part.textContent?.trim())).toEqual([
      'Department ·',
      'Positionmenu-1',
    ]);
    for (const part of parts) expect(part.style.whiteSpace).toBe('nowrap');
    expect(parts[1].querySelector('button')).not.toBeNull();
    expect(heads[1].querySelector<HTMLElement>('span')!.style.whiteSpace).toBe('nowrap');
    // a heading with no control is plain words
    expect(heads[2].querySelector('span')).toBeNull();
  });

  describe('the columns’ widths', () => {
    const KEY = 'credo.columns.minh-phat.test';
    const two = [{ heading: 'Product' }, { heading: 'Phone number', id: 'phone' }];
    const body = [{ key: 'a', cells: ['x', 'y'] }];
    const grip = (name: string) => screen.getByRole('separator', { name: `Resize column ${name}` });
    const widthOf = (heading: string) =>
      screen.getByRole('columnheader', { name: new RegExp(heading) }).style.width;

    beforeEach(() => window.localStorage.clear());

    it('a column’s own start width and least hold where widths are kept, a person’s width replaces the start, and a reset returns to it', () => {
      const given = [
        { heading: 'Product', width: 210, least: 190 },
        { heading: 'Phone number', id: 'phone' },
      ];
      draw(<DataTable columns={given} rows={body} storeAs={KEY} />);
      const head = screen.getByRole('columnheader', { name: /Product/ });
      expect(head.style.width).toBe('210px');
      expect(head.style.minWidth).toBe('190px');
      expect(widthOf('Phone number')).toBe('');
      // the drag stops at the given least
      const edge = grip('Product');
      fireEvent.pointerDown(edge, { clientX: 300, pointerId: 1 });
      fireEvent.pointerMove(edge, { clientX: 0, pointerId: 1 });
      fireEvent.pointerUp(edge, { pointerId: 1 });
      expect(widthOf('Product')).toBe('190px');
      fireEvent.doubleClick(edge);
      expect(widthOf('Product')).toBe('210px');
    });

    it('a giving column wraps its heading with its control kept on the last word, and cuts a long value with its whole text on hover', () => {
      const given = [
        { heading: 'Product' },
        {
          heading: 'Contract start date',
          id: 'start',
          control: <button>f</button>,
          width: 100,
          least: 80,
          give: true,
        },
      ];
      draw(
        <DataTable
          columns={given}
          rows={[{ key: 'a', cells: ['x', '21/08/2023 and more'] }]}
          storeAs={KEY}
        />,
      );

      const head = screen.getByRole('columnheader', { name: /Contract start date/ });
      expect(head.style.whiteSpace).toBe('');
      expect(head.firstChild?.textContent).toBe('Contract start ');
      expect(head.querySelector('span')?.textContent).toBe('datef');
      const cell = screen.getByRole('cell', { name: '21/08/2023 and more' });
      expect(cell.title).toBe('21/08/2023 and more');
      expect(cell.style.textOverflow).toBe('ellipsis');
      expect(screen.getByRole('cell', { name: 'x' }).title).toBe('');
    });

    it('a table with nowhere to keep widths has no grips', () => {
      draw(<DataTable columns={two} rows={body} />);

      expect(screen.queryByRole('separator')).toBeNull();
    });

    it('a drag of the grip resizes its column, never under its least, and is kept when it ends and only then', () => {
      draw(<DataTable columns={two} rows={body} storeAs={KEY} />);
      const edge = grip('Product');

      fireEvent.pointerDown(edge, { clientX: 100, pointerId: 1 });
      fireEvent.pointerMove(edge, { clientX: 260, pointerId: 1 });
      // jsdom lays nothing out, so the drag starts from the least width
      const start = leastWidth('Product', false);
      expect(widthOf('Product')).toBe(`${start + 160}px`);
      expect(window.localStorage.getItem(KEY)).toBeNull();
      fireEvent.pointerUp(edge, { pointerId: 1 });
      expect(JSON.parse(window.localStorage.getItem(KEY)!)).toEqual({ Product: start + 160 });

      fireEvent.pointerDown(edge, { clientX: 260, pointerId: 1 });
      fireEvent.pointerMove(edge, { clientX: 0, pointerId: 1 });
      fireEvent.pointerUp(edge, { pointerId: 1 });
      expect(
        (JSON.parse(window.localStorage.getItem(KEY)!) as Record<string, number>).Product,
      ).toBe(leastWidth('Product', false));
      // a release with no press keeps nothing
      window.localStorage.removeItem(KEY);
      fireEvent.pointerUp(grip('Phone number'), { pointerId: 1 });
      expect(window.localStorage.getItem(KEY)).toBeNull();
      // a move with no press does nothing
      fireEvent.pointerMove(grip('Phone number'), { clientX: 900, pointerId: 1 });
      expect(widthOf('Phone number')).toBe('');
    });

    it('the arrow keys resize by a step, kept at once, Home and a double-click put the column back', () => {
      draw(<DataTable columns={two} rows={body} storeAs={KEY} />);
      const edge = grip('Product');

      fireEvent.keyDown(edge, { key: 'ArrowRight' });
      fireEvent.keyDown(edge, { key: 'ArrowRight' });
      const wide = leastWidth('Product', false) + 32;
      expect(widthOf('Product')).toBe(`${wide}px`);
      expect(JSON.parse(window.localStorage.getItem(KEY)!)).toEqual({ Product: wide });
      fireEvent.keyDown(edge, { key: 'ArrowLeft' });
      expect(widthOf('Product')).toBe(`${wide - 16}px`);
      fireEvent.keyDown(edge, { key: 'Home' });
      expect(widthOf('Product')).toBe('');
      expect(window.localStorage.getItem(KEY)).toBeNull();

      fireEvent.keyDown(edge, { key: 'ArrowRight' });
      fireEvent.doubleClick(edge);
      expect(widthOf('Product')).toBe('');

      // any other key is left to the browser: nothing changes and it is not stopped
      fireEvent.keyDown(edge, { key: 'ArrowRight' });
      const before = widthOf('Product');
      expect(fireEvent.keyDown(edge, { key: 'Tab' })).toBe(true);
      expect(widthOf('Product')).toBe(before);
    });

    it('a width is the column’s own by its id: a switch of the headings’ language keeps it, and two columns with the same words are two', () => {
      window.localStorage.setItem(KEY, JSON.stringify({ phone: 200 }));
      const english = [{ heading: 'Product' }, { heading: 'Phone number', id: 'phone' }];
      const vietnamese = [{ heading: 'Sản phẩm' }, { heading: 'Số điện thoại', id: 'phone' }];
      const view = draw(<DataTable columns={english} rows={body} storeAs={KEY} />);
      expect(widthOf('Phone number')).toBe('200px');

      view.rerender(<DataTable columns={vietnamese} rows={body} storeAs={KEY} />);
      expect(widthOf('Số điện thoại')).toBe('200px');
      view.unmount();

      draw(
        <DataTable
          columns={[
            { heading: 'Name', id: 'first' },
            { heading: 'Name', id: 'second' },
          ]}
          rows={[{ key: 'a', cells: ['x', 'y'] }]}
          storeAs={KEY}
        />,
      );
      fireEvent.keyDown(screen.getAllByRole('separator')[0], { key: 'ArrowRight' });
      const [first, second] = screen.getAllByRole('columnheader');
      expect(first.style.width).not.toBe('');
      expect(second.style.width).toBe('');
    });

    it('widths are read on load by the column’s id, one for a column that is gone is ignored, and a broken or full storage gives the defaults', () => {
      window.localStorage.setItem(KEY, JSON.stringify({ phone: 200, gone: 300, Product: 'wide' }));
      const { unmount } = draw(<DataTable columns={two} rows={body} storeAs={KEY} />);
      expect(widthOf('Phone number')).toBe('200px');
      expect(widthOf('Product')).toBe('');
      unmount();

      window.localStorage.setItem(KEY, '{not json');
      const second = draw(<DataTable columns={two} rows={body} storeAs={KEY} />);
      expect(widthOf('Phone number')).toBe('');
      second.unmount();
      for (const stored of ['null', '5']) {
        window.localStorage.setItem(KEY, stored);
        const again = draw(<DataTable columns={two} rows={body} storeAs={KEY} />);
        expect(widthOf('Phone number')).toBe('');
        again.unmount();
      }
      draw(<DataTable columns={two} rows={body} storeAs={KEY} />);
      const refuse = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('full');
      });
      fireEvent.keyDown(grip('Product'), { key: 'ArrowRight' });
      expect(widthOf('Product')).not.toBe('');
      refuse.mockRestore();
    });

    it('a column menu in the table has the one entry that puts every width back, off while none is set', async () => {
      draw(
        <DataTable
          columns={[
            { heading: 'Product', control: <ColumnMenu column="Product" sort={null} /> },
            { heading: 'Qty' },
          ]}
          rows={body}
          storeAs={KEY}
        />,
      );
      await userEvent.click(screen.getByRole('button', { name: 'Sort by Product' }));
      expect(
        screen.getByRole('menuitem', { name: 'Reset column widths' }).getAttribute('data-disabled'),
      ).toBe('true');
      await userEvent.keyboard('{Escape}');

      fireEvent.keyDown(grip('Qty'), { key: 'ArrowRight' });
      await userEvent.click(screen.getByRole('button', { name: 'Sort by Product' }));
      await userEvent.click(screen.getByRole('menuitem', { name: 'Reset column widths' }));
      expect(window.localStorage.getItem(KEY)).toBeNull();
      expect(widthOf('Qty')).toBe('');
    });
  });
});
