import { Select } from '@mantine/core';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { choose } from '../../../tests/choose';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { draw } from '../../../tests/render';
import { SIZES, WIDTHS } from '../../design-system/tokens';
import { DICTIONARIES } from '../../i18n';
import { FilterBar, type BarFilter } from './FilterBar';

const words = DICTIONARIES.en.staff;

const user = userEvent.setup();

/** A select that says what it filters, as the screens draw theirs. */
const select = (label: string, onChange: (value: string) => void = vi.fn()) => (
  <select aria-label={label} onChange={(event) => onChange(event.currentTarget.value)}>
    <option value="">all</option>
    <option value="a">A</option>
  </select>
);

const filters = (more: Partial<Record<string, Partial<BarFilter>>> = {}, change = vi.fn()) =>
  [
    { key: 'status', label: 'Status', set: false, row: 'always', control: select('Status') },
    {
      key: 'department',
      label: 'Department',
      set: false,
      row: 'always',
      control: select('Department'),
    },
    {
      key: 'position',
      label: 'Position',
      set: false,
      row: 'wide',
      control: select('Position', change),
    },
    { key: 'contract', label: 'Contract', set: false, row: 'never', control: select('Contract') },
  ].map((filter) => ({ ...filter, ...more[filter.key] }) as BarFilter);

const search = <input aria-label="Search" />;
const bar = (list: BarFilter[]) => draw(<FilterBar search={search} filters={list} />);

beforeEach(() => hideByWidthNow());

describe('FilterBar', () => {
  it('at a PC draws the search and the filters of its row, and no “More” where nothing is left over', () => {
    bar(filters().slice(0, 3));

    for (const name of ['Search', 'Status', 'Department', 'Position'])
      expect(screen.getAllByLabelText(name)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /More/ })).toBeNull();
  });

  it('at a tablet “More” holds the position, and the row’s copy of it is not drawn', async () => {
    atWidth('rows');
    bar(filters().slice(0, 3));

    expect(screen.queryByRole('combobox', { name: 'Position' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'More' }));
    const popover = await screen.findByRole('dialog');
    expect(within(popover).getByRole('combobox', { name: 'Position' })).toBeDefined();
    expect(within(popover).getByText('Position')).toBeDefined();
    // the filters of the row stay in the row
    expect(within(popover).queryByRole('combobox', { name: 'Status' })).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Status' })).toBeDefined();
  });

  it('a filter left in “More” whatever the width keeps “More” at a PC, holding only that one', async () => {
    bar(filters());

    await user.click(screen.getByRole('button', { name: 'More' }));
    const popover = await screen.findByRole('dialog');
    expect(within(popover).getByRole('combobox', { name: 'Contract' })).toBeDefined();
    expect(within(popover).queryByRole('combobox', { name: 'Position' })).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Position' })).toBeDefined();
  });

  it('at a PC “More” lists only the filters left in it, a wide filter’s name hidden with its control', async () => {
    bar(filters());

    await user.click(screen.getByRole('button', { name: 'More' }));
    const popover = await screen.findByRole('dialog');
    const shown = (name: string) =>
      within(popover)
        .queryAllByText(name)
        .some((text) => getComputedStyle(text.closest('div')!).display !== 'none');
    expect(shown('Contract')).toBe(true);
    expect(shown('Position')).toBe(false);
  });

  it('the badge counts the set filters inside “More” at the width, none shown at none, and names the count', () => {
    atWidth('rows');
    const { rerender } = bar(filters());
    expect(screen.getByRole('button', { name: 'More' })).toBeDefined();
    expect(screen.queryByText('2')).toBeNull();

    rerender(
      <FilterBar
        search={search}
        filters={filters({
          position: { set: true },
          contract: { set: true },
          status: { set: true },
        })}
      />,
    );
    expect(screen.getByRole('button', { name: 'More (Filters set: 2)' })).toBeDefined();
    expect(screen.getByText('2')).toBeDefined();

    // at a PC the position is in the row, so only the contract is counted
    cleanup();
    atWidth('wide');
    bar(filters({ position: { set: true }, contract: { set: true } }));
    expect(screen.getByRole('button', { name: 'More (Filters set: 1)' })).toBeDefined();
  });

  it('a change in the popover applies at once and the popover stays until it is closed', async () => {
    atWidth('rows');
    const change = vi.fn();
    bar(filters({}, change));

    await user.click(screen.getByRole('button', { name: 'More' }));
    const popover = await screen.findByRole('dialog');
    await user.selectOptions(within(popover).getByRole('combobox', { name: 'Position' }), 'A');
    expect(change).toHaveBeenCalledWith('a');
    expect(screen.getByRole('dialog')).toBeDefined();
  });

  it('Escape closes it and gives the focus back to “More”; a press outside closes it too, and a press on “More” again', async () => {
    atWidth('rows');
    bar(filters());
    const more = screen.getByRole('button', { name: 'More' });
    expect(more.getAttribute('aria-expanded')).toBe('false');

    await user.click(more);
    await screen.findByRole('dialog');
    expect(more.getAttribute('aria-expanded')).toBe('true');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(more);

    await user.click(more);
    await screen.findByRole('dialog');
    await user.click(screen.getByLabelText('Search'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(more);
    await screen.findByRole('dialog');
    await user.click(more);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('the search is never drawn narrower than the sizes table’s least, however many filters the row holds', () => {
    bar(filters());

    const box = screen.getByLabelText('Search').parentElement!;
    expect(box.getAttribute('style')).toContain(`${SIZES.searchLeast / 16}rem`);
    expect(SIZES.searchLeast).toBe(240);
  });

  it('a Mantine drop-down in the popover keeps it open when an option is pressed, and its Escape closes the list before the popover', async () => {
    atWidth('rows');
    const change = vi.fn();
    const control = (
      <Select
        aria-label="Position"
        data={['A', 'B']}
        comboboxProps={{ withinPortal: false }}
        onChange={change}
      />
    );
    bar(filters({ position: { control } }));

    await user.click(screen.getByRole('button', { name: 'More' }));
    const popover = await screen.findByRole('dialog');
    const box = within(popover).getByRole('combobox', { name: 'Position' });
    await choose(user, box, 'B');
    expect(change).toHaveBeenCalledWith('B', expect.anything());
    expect(screen.getByRole('dialog')).toBeDefined();

    await user.click(box);
    expect(box.getAttribute('aria-expanded')).toBe('true');
    await user.keyboard('{Escape}');
    expect(box.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('dialog')).toBeDefined();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('draws the clear button after the filters, outside “More”, only while a clear is given, and a press calls it', async () => {
    const clear = vi.fn();
    const { rerender } = bar(filters().slice(0, 3));
    expect(screen.queryByRole('button', { name: words.filtersClear })).toBeNull();

    rerender(<FilterBar search={search} filters={filters().slice(0, 3)} clear={clear} />);
    const button = screen.getByRole('button', { name: words.filtersClear });
    expect(button.closest('[role="dialog"]')).toBeNull();
    await user.click(button);
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it('draws what it is given for the table’s columns from a PC’s width alone, after “More” and before the clear button', () => {
    const columns = <button type="button">Columns</button>;
    const { rerender } = draw(
      <FilterBar search={search} filters={filters()} columns={columns} clear={vi.fn()} />,
    );
    const order = [...document.querySelectorAll('button')].map((button) => button.textContent);
    expect(order.indexOf('Columns')).toBeGreaterThan(order.indexOf('More'));
    const clear = screen.getByRole('button', { name: words.filtersClear });
    expect(screen.getByRole('button', { name: 'Columns' }).compareDocumentPosition(clear)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );

    rerender(<FilterBar search={search} filters={filters()} />);
    expect(screen.queryByRole('button', { name: 'Columns' })).toBeNull();

    cleanup();
    atWidth('rows');
    draw(<FilterBar search={search} filters={filters()} columns={columns} />);
    expect(screen.queryByRole('button', { name: 'Columns' })).toBeNull();
  });

  it('a wide filter is in “More” at a tablet’s width with or without the clear button', async () => {
    atWidth('rows');
    const room = filters({ department: { row: 'wide' } }).slice(0, 3);
    const { rerender } = bar(room);
    expect(screen.queryByRole('combobox', { name: 'Department' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'More' }));
    let popover = await screen.findByRole('dialog');
    expect(within(popover).getByRole('combobox', { name: 'Department' })).toBeDefined();
    await user.keyboard('{Escape}');

    rerender(<FilterBar search={search} filters={room} clear={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'More' }));
    popover = await screen.findByRole('dialog');
    expect(within(popover).getByRole('combobox', { name: 'Department' })).toBeDefined();
  });

  it('draws a bar with no look and no link as it was: a name above each filter in one stack, no link, no columns', async () => {
    atWidth('rows');
    bar(filters());
    expect(screen.queryByRole('button', { name: words.filterLink })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'More' }));
    const popover = await screen.findByRole('dialog');
    expect(popover.getAttribute('style')).toContain(`${WIDTHS.popover / 16}rem`);
    expect(popover.querySelector('[data-look]')).toBeNull();
    const stack = popover.firstElementChild!;
    expect(popover.children).toHaveLength(1);
    const fields = [...stack.children];
    expect(fields.map((field) => field.tagName)).toEqual(['DIV', 'DIV']);
    for (const field of fields) {
      expect(field.children).toHaveLength(2);
      expect(field.children[0].tagName).toBe('P');
      expect(field.children[0].getAttribute('aria-hidden')).toBe('true');
    }
    expect(fields.map((field) => field.children[0].textContent)).toEqual(['Position', 'Contract']);
  });

  it('a filter that gives way waits in “More” from a PC only while the row has no room for every control', async () => {
    let room = 800;
    // the layout the test page has none of: each control 200 wide in a row of `room`
    const width = vi
      .spyOn(HTMLElement.prototype, 'offsetWidth', 'get')
      .mockImplementation(() => 200);
    const row = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockImplementation(() => room);
    const list = filters({ position: { gives: true } }).slice(0, 3);
    const { rerender } = bar(list);

    // the search at its least (240), three controls of 200 and the clear button's 36 are 876: too wide for 800
    await user.click(screen.getByRole('button', { name: 'More' }));
    const popover = await screen.findByRole('dialog');
    expect(within(popover).getByRole('combobox', { name: 'Position' })).toBeDefined();
    expect(within(popover).queryByRole('combobox', { name: 'Status' })).toBeNull();
    await user.keyboard('{Escape}');

    room = 876;
    rerender(<FilterBar search={search} filters={list} />);
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
    expect(document.querySelector('[data-squeezed]')).toBeNull();

    // a row not laid out yet has no width, and nothing overflows it
    room = 0;
    rerender(<FilterBar search={search} filters={list} />);
    expect(document.querySelector('[data-squeezed]')).toBeNull();
    width.mockRestore();
    row.mockRestore();
  });

  it('counts the clear button’s room drawn or not, so that the first choice made moves no filter', async () => {
    // a press at a PC is 36, every other control 200
    const width = vi
      .spyOn(HTMLElement.prototype, 'offsetWidth', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return this.querySelector(`[aria-label="${words.filtersClear}"]`) ? 36 : 200;
      });
    // the search (240) and three controls fit, the clear button's 36 beside them does not
    const row = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(860);
    try {
      const list = filters({ position: { gives: true } }).slice(0, 3);
      const { rerender } = bar(list);
      expect(document.querySelector('[data-squeezed]')).not.toBeNull();
      rerender(<FilterBar search={search} filters={list} clear={vi.fn()} />);
      expect(document.querySelector('[data-squeezed]')).not.toBeNull();
    } finally {
      width.mockRestore();
      row.mockRestore();
    }
  });

  it('shuts “More” as its button goes, so that it does not come back open by itself', async () => {
    let room = 800;
    const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
    const row = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockImplementation(() => room);
    try {
      const list = filters({ position: { gives: true } }).slice(0, 3);
      const { rerender } = bar(list);
      await user.click(screen.getByRole('button', { name: 'More' }));
      await screen.findByRole('dialog');

      room = 2000;
      rerender(<FilterBar search={search} filters={list} />);
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      room = 800;
      rerender(<FilterBar search={search} filters={list} />);
      expect(screen.getByRole('button', { name: 'More' }).getAttribute('aria-expanded')).toBe(
        'false',
      );
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally {
      width.mockRestore();
      row.mockRestore();
    }
  });

  it('watches the row’s width with one observer however often it is drawn, measures again when it tells, and lets it go with the bar', () => {
    let room = 800;
    const made: { tell: () => void; disconnect: ReturnType<typeof vi.fn> }[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        disconnect = vi.fn();
        observe = vi.fn();
        unobserve = vi.fn();
        tell: () => void;
        constructor(tell: () => void) {
          this.tell = tell;
          made.push(this);
        }
      },
    );
    const width = vi
      .spyOn(HTMLElement.prototype, 'offsetWidth', 'get')
      .mockImplementation(() => 200);
    const row = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockImplementation(() => room);
    try {
      const list = filters({ position: { gives: true } }).slice(0, 3);
      const { rerender, unmount } = bar(list);
      rerender(<FilterBar search={search} filters={list} />);
      rerender(<FilterBar search={search} filters={list} />);
      expect(made).toHaveLength(1);
      expect(document.querySelector('[data-squeezed]')).not.toBeNull();

      room = 876;
      act(() => made[0].tell());
      expect(document.querySelector('[data-squeezed]')).toBeNull();
      expect(made[0].disconnect).not.toHaveBeenCalled();
      unmount();
      expect(made[0].disconnect).toHaveBeenCalledOnce();
    } finally {
      width.mockRestore();
      row.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  const SWITCH: BarFilter = {
    key: 'late',
    label: 'Late',
    set: true,
    row: 'never',
    look: 'switch',
    control: <input type="checkbox" role="switch" aria-label="Late ones" />,
  };
  const RANGE: BarFilter = {
    key: 'ordered',
    label: 'Ordered',
    set: false,
    row: 'never',
    look: 'range',
    control: <div aria-label="Ordered days">range</div>,
  };

  it('stands a switch with its sentence and no name above it, and a range in a right column, the popover two columns as wide as the page allows', async () => {
    bar([...filters().slice(0, 1), SWITCH, RANGE]);
    await user.click(screen.getByRole('button', { name: 'More (Filters set: 1)' }));
    const popover = await screen.findByRole('dialog');
    expect(popover.getAttribute('style')).toContain(`min(${WIDTHS.popoverTwo}px, calc(100vw - `);
    const [left, right] = popover.firstElementChild!.children;
    expect(left.textContent).toBe('');
    expect(within(left as HTMLElement).getByRole('switch', { name: 'Late ones' })).toBeDefined();
    expect(within(right as HTMLElement).getByLabelText('Ordered days')).toBeDefined();
    // neither says its name above its control: a switch has its sentence, a range names itself
    expect(popover.textContent).not.toContain('Late');
    expect(popover.textContent).not.toContain('Ordered');
    expect(popover.querySelectorAll('[data-look="switch"]')).toHaveLength(1);
    expect(popover.querySelectorAll('[data-look="range"]')).toHaveLength(1);
  });

  it('keeps one stack where “More” holds a switch and no range', async () => {
    atWidth('rows');
    bar([...filters().slice(0, 3), SWITCH]);
    await user.click(screen.getByRole('button', { name: /More/ }));
    const popover = await screen.findByRole('dialog');
    expect(popover.getAttribute('style')).toContain(`${WIDTHS.popover / 16}rem`);
    expect(popover.firstElementChild!.children).toHaveLength(2);
  });

  it('draws the link icon after “More” and the columns and before the clear button, from 768, and copies the address with “Copied” said for two seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const copy = vi.spyOn(navigator.clipboard, 'writeText');
      const address = vi.fn(() => 'https://app.example/orders?f=abc');
      const columns = <button type="button">Columns</button>;
      draw(
        <FilterBar
          search={search}
          filters={filters()}
          columns={columns}
          link={address}
          clear={vi.fn()}
        />,
      );
      const order = [...document.querySelectorAll('button')].map(
        (button) => button.getAttribute('aria-label') ?? button.textContent,
      );
      expect(order.indexOf(words.filterLink)).toBeGreaterThan(order.indexOf('Columns'));
      expect(order.indexOf(words.filterLink)).toBeLessThan(order.indexOf(words.filtersClear));
      expect(address).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: words.filterLink }));
      expect(copy).toHaveBeenCalledExactlyOnceWith('https://app.example/orders?f=abc');
      expect(await screen.findByRole('button', { name: words.filterLinkCopied })).toBeDefined();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2100);
      });
      expect(screen.getByRole('button', { name: words.filterLink })).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('draws no link icon on a phone, and none where the screen gives no link', () => {
    atWidth('phone');
    draw(<FilterBar search={search} filters={filters()} link={() => 'x'} />);
    expect(screen.queryByRole('button', { name: words.filterLink })).toBeNull();
    cleanup();
    atWidth('wide');
    draw(<FilterBar search={search} filters={filters()} />);
    expect(screen.queryByRole('button', { name: words.filterLink })).toBeNull();
  });
});
