import type { PermissionLayer } from '@credo/shared';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { atWidth } from '../../../tests/width';
import { draw } from '../../../tests/render';
import { createI18n, DICTIONARIES } from '../../i18n';
import { rightsTable } from '../../permissionLabels';
import { RightsTable } from './RightsTable';

const words = DICTIONARIES.vi.permissions;
const choice = { follow: words.follow, allow: words.allow, refuse: words.refuse };

const table = (props: Partial<Parameters<typeof RightsTable>[0]> = {}) => {
  const onChange = vi.fn();
  const layer: PermissionLayer = props.layer ?? {};
  draw(
    <RightsTable
      label="Kho"
      mode="allow"
      layer={layer}
      words={choice}
      {...rightsTable(createI18n('vi').getFixedT('vi'), (id) => layer[id] === true)}
      needs={() => undefined}
      line={(id) => <p key={id}>{words[id.replace('.', '_') as 'customers_canView']}</p>}
      onChange={onChange}
      {...props}
    />,
    'vi',
  );
  return onChange;
};

describe('RightsTable', () => {
  it('draws a row a record and a column an act, each cell named by its right’s own words', () => {
    table({ layer: { 'orders.canView': true } });

    const grid = screen.getByRole('table', { name: words.records });
    expect(
      within(grid)
        .getAllByRole('columnheader')
        .map((head) => head.textContent),
    ).toEqual([words.act.view, words.act.create, words.act.edit, words.act.delete]);
    expect(
      within(grid)
        .getAllByRole('rowheader')
        .map((head) => head.textContent),
    ).toEqual([
      words.area.customers,
      words.area.products,
      words.area.orders,
      words.area.deliveries,
    ]);
    expect(
      screen.getByRole<HTMLInputElement>('checkbox', { name: words.orders_canView }).checked,
    ).toBe(true);
    expect(
      screen.getByRole<HTMLInputElement>('checkbox', { name: words.orders_canEdit }).checked,
    ).toBe(false);
    expect(screen.getAllByRole('checkbox')).toHaveLength(
      rightsTable(createI18n('vi').getFixedT('vi'), () => false)
        .rows.flatMap((row) => row.cells)
        .filter(Boolean).length,
    );
  });

  it('a tick in a cell changes that one right and no other', async () => {
    const onChange = table();

    await userEvent.click(screen.getByRole('checkbox', { name: words.products_canEdit }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('products.canEdit', true);
  });

  it('an act a record does not have is an empty cell, named for it', () => {
    table();

    // a delivery request is made by an order, never added
    expect(screen.getAllByRole('cell', { name: words.noAct })).toHaveLength(1);
    expect(screen.queryByRole('checkbox', { name: words.deliveries_canDeliver })).toBeNull();
  });

  it('a position’s cell holds follow, allow and refuse, follow the default, and says which icon is which above the table', async () => {
    const onChange = table({
      mode: 'each',
      layer: { 'customers.canEdit': false, 'products.canView': true },
    });

    const cell = (id: string) => screen.getByRole('radiogroup', { name: `Kho: ${id}` });
    expect(
      within(cell(words.orders_canView)).getByRole<HTMLInputElement>('radio', {
        name: words.follow,
      }).checked,
    ).toBe(true);
    expect(
      within(cell(words.products_canView)).getByRole<HTMLInputElement>('radio', {
        name: words.allow,
      }).checked,
    ).toBe(true);
    expect(
      within(cell(words.customers_canEdit)).getByRole<HTMLInputElement>('radio', {
        name: words.refuse,
      }).checked,
    ).toBe(true);
    // the line above the table: the word of each icon, said in text
    const legend = screen.getByRole('table').previousElementSibling!;
    expect(legend.textContent).toBe(`${words.follow}${words.allow}${words.refuse}`);
    await userEvent.click(within(cell(words.orders_canView)).getByText(words.refuse));
    expect(onChange).toHaveBeenLastCalledWith('orders.canView', false);
    await userEvent.click(within(cell(words.products_canView)).getByText(words.follow));
    expect(onChange).toHaveBeenLastCalledWith('products.canView', undefined);
    await userEvent.click(within(cell(words.orders_canEdit)).getByText(words.allow));
    expect(onChange).toHaveBeenLastCalledWith('orders.canEdit', true);
  });

  it('a person’s cell says what the right comes to and where it comes from, in words under the choice', () => {
    table({
      mode: 'each',
      layer: { 'orders.canView': true },
      said: (id) => ({
        allowed: id === 'orders.canView',
        from: id === 'orders.canView' ? words.fromPerson : words.fromNone,
      }),
    });

    const cell = screen
      .getByRole('radiogroup', { name: `Kho: ${words.orders_canView}` })
      .closest('td')!;
    expect(within(cell).getByText(words.allowed)).toBeTruthy();
    expect(within(cell).getByText(words.fromPerson)).toBeTruthy();
    const other = screen
      .getByRole('radiogroup', { name: `Kho: ${words.orders_canEdit}` })
      .closest('td')!;
    expect(within(other).getByText(words.notAllowed)).toBeTruthy();
    expect(within(other).getByText(words.fromNone)).toBeTruthy();
  });

  it('says in the cell that a right granted without the one it needs needs it', () => {
    table({ needs: (id) => (id === 'orders.canEdit' ? 'needs view' : undefined) });

    expect(screen.getAllByText('needs view')).toHaveLength(1);
  });

  it('on a phone each record is a folded row with how many of its rights are held, and no table', async () => {
    atWidth('phone');
    table({ layer: { 'orders.canView': true, 'orders.canEdit': true } });

    expect(screen.queryByRole('table')).toBeNull();
    const row = screen.getByRole('button', { name: words.area.orders });
    expect(row.textContent).toContain('2/4');
    expect(screen.getByRole('button', { name: words.area.customers }).textContent).toContain('0/4');
    await userEvent.click(row);
    expect(screen.getAllByText(words.orders_canView).length).toBeGreaterThan(0);
  });

  it('at a tablet’s width a department’s ticks stay a table', () => {
    atWidth('rows');
    table({ layer: { 'orders.canView': true } });
    expect(screen.getByRole('table', { name: words.records })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.area.orders })).toBeNull();
  });

  it.each(['position', 'person'] as const)(
    'at a tablet’s width a %s’s rights are folded rows, and at a PC a table',
    (who) => {
      atWidth('rows');
      const said = who === 'person' ? () => ({ allowed: true, from: words.fromPerson }) : undefined;
      table({ mode: 'each', layer: { 'orders.canView': true }, said });
      expect(screen.queryByRole('table')).toBeNull();
      expect(screen.getByRole('button', { name: words.area.orders }).textContent).toContain('1/4');
      cleanup();
      atWidth('wide');
      table({ mode: 'each', layer: {}, said });
      expect(screen.getByRole('table', { name: words.records })).toBeTruthy();
    },
  );
});
