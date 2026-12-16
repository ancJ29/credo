import { Select } from '@mantine/core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { choose } from '../../../tests/choose';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { draw } from '../../../tests/render';
import { SIZES } from '../../design-system/tokens';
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

    await user.click(more);
    await screen.findByRole('dialog');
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
});
