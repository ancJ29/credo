import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { TOKENS, WEIGHTS } from '../../design-system/tokens';
import { createDeviceStore } from '../../device';
import { DataTable, leastWidth } from './DataTable';

/** The table as a page draws it: the widths this device kept, kept again at each change. */
function Kept(props: Omit<ComponentProps<typeof DataTable>, 'widths' | 'onWidths'>) {
  const kept = createDeviceStore(window.localStorage).columnWidths('test');
  return <DataTable {...props} widths={kept.widths} onWidths={kept.keep} />;
}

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
  it('a number column and the total sit at the right, and every row lights under the pointer', () => {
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

  it('a silent heading is said to a reader alone: the column is named, and no word is drawn', () => {
    draw(
      <DataTable
        columns={[{ heading: 'Product' }, { heading: 'Take away', silent: true }]}
        rows={[{ key: 'rice', cells: ['Sticky rice', 'x'] }]}
      />,
    );

    const head = screen.getByRole('columnheader', { name: 'Take away' });
    expect(within(head).getByText('Take away').className).toMatch(/visually-?hidden/i);
    expect(screen.getByRole('columnheader', { name: 'Product' })).toBeTruthy();
  });

  it('with no total it draws no total line', () => {
    draw(<DataTable columns={columns} rows={rows} />);

    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(document.querySelector('tfoot')).toBeNull();
  });

  it('given `stickyFirst` only the first column’s heading is the sticky one, and with none no column is (the cells’ ground is the pins’)', () => {
    const positions = () => screen.getAllByRole('columnheader').map((cell) => cell.style.position);
    const kept = { widths: () => ({}), onWidths: () => undefined };
    const { unmount } = draw(<DataTable columns={columns} rows={rows} stickyFirst {...kept} />);
    expect(positions()[0]).toBe('sticky');
    expect(positions().slice(1).includes('sticky')).toBe(false);
    unmount();

    draw(<DataTable columns={columns} rows={rows} {...kept} />);
    expect(positions().includes('sticky')).toBe(false);
  });

  it('a sticky first column keeps its place when widths are kept: it is sticky, not relative, so its grip is still placed by it', () => {
    draw(
      <DataTable
        columns={columns}
        rows={rows}
        stickyFirst
        widths={() => ({})}
        onWidths={() => undefined}
      />,
    );
    expect(screen.getByRole('columnheader', { name: /Product/ }).style.position).toBe('sticky');
    expect(screen.getByRole('columnheader', { name: /Quantity/ }).style.position).toBe('relative');
  });

  it('given a label the table is named for a reader, and with none it is unnamed', () => {
    const { unmount } = draw(<DataTable columns={columns} rows={rows} label="Day figures" />);
    expect(screen.getByRole('table', { name: 'Day figures' })).toBeTruthy();
    unmount();

    draw(<DataTable columns={columns} rows={rows} />);
    expect(screen.getByRole('table').getAttribute('aria-label')).toBeNull();
  });

  it('the least width of a column with a control keeps each part of its heading, and room for the control', () => {
    expect(leastWidth('Department · Position', true)).toBe(10 * 9 + 56);
    expect(leastWidth('Department Position', false)).toBe(10 * 9 + 32);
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

  it('a name that is a link in a cell opens its page', async () => {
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

  it('a column’s control follows the last word of its heading, and each part of the heading between “ · ” stays whole on one line', () => {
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
    const KEY = 'credo.columns.operator.test';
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
      draw(<Kept columns={given} rows={body} />);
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
      draw(<Kept columns={given} rows={[{ key: 'a', cells: ['x', '21/08/2023 and more'] }]} />);

      const head = screen.getByRole('columnheader', { name: /Contract start date/ });
      expect(head.style.whiteSpace).toBe('');
      expect(head.firstChild?.textContent).toBe('Contract start ');
      expect(head.querySelector('span')?.textContent).toBe('datef');
      const cell = screen.getByRole('cell', { name: '21/08/2023 and more' });
      expect(cell.title).toBe('21/08/2023 and more');
      expect(cell.style.textOverflow).toBe('ellipsis');
      expect(screen.getByRole('cell', { name: 'x' }).title).toBe('');
    });

    it('a giving column cuts a long text alone: a drawn part and a column of a fixed form are whole, on one line', () => {
      const given = [
        { heading: 'Kind', give: true },
        { heading: 'Day', give: true, whole: true },
      ];
      draw(
        <Kept
          columns={given}
          rows={[{ key: 'a', cells: [<span key="badge">A badge</span>, '21/08/2023'] }]}
        />,
      );

      for (const name of ['A badge', '21/08/2023']) {
        const cell = screen.getByRole('cell', { name });
        expect(cell.style.maxWidth, name).toBe('');
        expect(cell.style.overflow, name).toBe('');
        expect(cell.style.whiteSpace, name).toBe('nowrap');
      }
      // A badge clips itself: its box is as wide as all its words, so the column cannot shrink under it. A text has no box.
      const box = screen.getByRole('cell', { name: 'A badge' }).firstElementChild!;
      expect(getComputedStyle(box).width).toBe('max-content');
      expect(screen.getByRole('cell', { name: '21/08/2023' }).firstElementChild).toBeNull();
    });

    it('a drawn part in a column that does not give stands in its cell as it is', () => {
      draw(
        <Kept
          columns={two}
          rows={[{ key: 'a', cells: [<span key="badge">A badge</span>, 'x'] }]}
        />,
      );

      const part = screen.getByRole('cell', { name: 'A badge' }).firstElementChild!;
      expect(part.textContent).toBe('A badge');
      expect(part.tagName).toBe('SPAN');
    });

    it('a table with nowhere to keep widths has no grips', () => {
      draw(<DataTable columns={two} rows={body} />);

      expect(screen.queryByRole('separator')).toBeNull();
    });

    it('a drag of the grip resizes its column, never under its least, and is kept when it ends and only then', () => {
      draw(<Kept columns={two} rows={body} />);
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
      draw(<Kept columns={two} rows={body} />);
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
      const view = draw(<Kept columns={english} rows={body} />);
      expect(widthOf('Phone number')).toBe('200px');

      view.rerender(<Kept columns={vietnamese} rows={body} />);
      expect(widthOf('Số điện thoại')).toBe('200px');
      view.unmount();

      draw(
        <Kept
          columns={[
            { heading: 'Name', id: 'first' },
            { heading: 'Name', id: 'second' },
          ]}
          rows={[{ key: 'a', cells: ['x', 'y'] }]}
        />,
      );
      fireEvent.keyDown(screen.getAllByRole('separator')[0], { key: 'ArrowRight' });
      const [first, second] = screen.getAllByRole('columnheader');
      expect(first.style.width).not.toBe('');
      expect(second.style.width).toBe('');
    });

    it('review later 1: a table drawn again with its page not drawn again reads the widths kept last, never the ones the page read earlier', () => {
      const store = createDeviceStore(window.localStorage).columnWidths('test');
      function Shown() {
        const [on, setOn] = useState(true);
        return (
          <>
            <button onClick={() => setOn(!on)}>Toggle</button>
            {on && (
              <DataTable columns={two} rows={body} widths={store.widths} onWidths={store.keep} />
            )}
          </>
        );
      }
      draw(<Shown />);
      fireEvent.keyDown(grip('Product'), { key: 'ArrowRight' });
      const dragged = widthOf('Product');
      expect(dragged).not.toBe('');

      fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));
      fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));

      expect(widthOf('Product')).toBe(dragged);
    });

    it('a width kept for a column that is hidden now is kept when another column is resized, and the column has it when it comes back', () => {
      window.localStorage.setItem(KEY, JSON.stringify({ phone: 200, hidden: 300 }));
      const { unmount } = draw(<Kept columns={two} rows={body} />);
      fireEvent.keyDown(grip('Product'), { key: 'ArrowRight' });
      const saved = JSON.parse(window.localStorage.getItem(KEY)!) as Record<string, number>;
      expect(saved).toMatchObject({ phone: 200, hidden: 300 });
      expect(Object.keys(saved)).toHaveLength(3);
      unmount();

      draw(
        <Kept
          columns={[...two, { heading: 'Back', id: 'hidden' }]}
          rows={[{ key: 'a', cells: ['x', 'y', 'z'] }]}
        />,
      );
      expect(widthOf('Back')).toBe('300px');
    });

    it('a firm column is never drawn under its start width until it is dragged, and the drag may take it down to its least', () => {
      const given = [
        { heading: 'Product', width: 210, least: 80, firm: true },
        { heading: 'Phone number', id: 'phone', width: 120, least: 80 },
      ];
      draw(<Kept columns={given} rows={body} />);
      const head = (name: string) => screen.getByRole('columnheader', { name: new RegExp(name) });
      expect(head('Product').style.minWidth).toBe('210px');
      expect(head('Phone number').style.minWidth).toBe('80px');
      const edge = grip('Product');
      fireEvent.pointerDown(edge, { clientX: 300, pointerId: 1 });
      fireEvent.pointerMove(edge, { clientX: 0, pointerId: 1 });
      fireEvent.pointerUp(edge, { pointerId: 1 });
      expect(head('Product').style.width).toBe('80px');
      expect(head('Product').style.minWidth).toBe('80px');
    });

    it('widths are read on load by the column’s id, one for a column that is gone is ignored, and a broken or full storage gives the defaults', () => {
      window.localStorage.setItem(KEY, JSON.stringify({ phone: 200, gone: 300, Product: 'wide' }));
      const { unmount } = draw(<Kept columns={two} rows={body} />);
      expect(widthOf('Phone number')).toBe('200px');
      expect(widthOf('Product')).toBe('');
      unmount();

      window.localStorage.setItem(KEY, '{not json');
      const second = draw(<Kept columns={two} rows={body} />);
      expect(widthOf('Phone number')).toBe('');
      second.unmount();
      for (const stored of ['null', '5']) {
        window.localStorage.setItem(KEY, stored);
        const again = draw(<Kept columns={two} rows={body} />);
        expect(widthOf('Phone number')).toBe('');
        again.unmount();
      }
      draw(<Kept columns={two} rows={body} />);
      const refuse = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('full');
      });
      fireEvent.keyDown(grip('Product'), { key: 'ArrowRight' });
      expect(widthOf('Product')).not.toBe('');
      refuse.mockRestore();
    });
  });

  it('draws a band across the table above a row that carries one, and a row its own ground; with neither it draws as before', () => {
    const plain = draw(<DataTable columns={columns} rows={rows} />);
    const before = plain.container.innerHTML;
    expect(screen.queryByRole('heading')).toBeNull();
    plain.unmount();
    const banded = draw(
      <DataTable
        columns={columns}
        rows={[
          { key: 'rice', band: 'Hôm nay · 2 đơn', ground: 'rgb(255, 0, 0)', cells: rows[0].cells },
          { key: 'tea', cells: rows[1].cells },
        ]}
      />,
    );
    const band = screen.getByRole('heading', { name: 'Hôm nay · 2 đơn' });
    expect(band.closest('td')!.getAttribute('colspan')).toBe('2');
    expect(
      band
        .closest('tr')!
        .nextElementSibling!.contains(screen.getByRole('cell', { name: 'Sticky rice' })),
    ).toBe(true);
    expect(
      screen.getByRole('cell', { name: 'Sticky rice' }).closest('tr')!.style.backgroundColor,
    ).toBe('rgb(255, 0, 0)');
    expect(
      screen.getByRole('cell', { name: 'Jasmine tea' }).closest('tr')!.style.backgroundColor,
    ).toBe('');
    expect(banded.container.innerHTML).not.toBe(before);
  });
});

describe('DataTable with something under a row', () => {
  it('draws it as a row across every column, on the row’s own ground, with no rule between', () => {
    draw(
      <DataTable
        columns={columns}
        rows={[{ ...rows[0], under: 'Sizes', ground: 'var(--urgent)' }, rows[1]]}
      />,
    );
    const [, first, under, second] = screen.getAllByRole('row');
    expect(under.textContent).toBe('Sizes');
    expect(under.querySelector('td')!.colSpan).toBe(2);
    expect(under.getAttribute('style')).toBe(
      first.getAttribute('style')!.replace(/border-bottom[^;]*;\s*/, ''),
    );
    expect(first.style.borderBottom).toMatch(/none|medium/);
    expect(second.style.borderBottom).toBe('');
  });
});
