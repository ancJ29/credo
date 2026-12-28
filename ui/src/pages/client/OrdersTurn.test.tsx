import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { colourValues } from '@credo/shared';
import { choose, optionsOf } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
/** A person of the warehouse and one of the office; the owner, no person, has no department. */
const [WAREHOUSE, OFFICE] = ['EMP-0004', 'EMP-0002'];
const mark = words.orders.yourTurn;
/** A phone group's rows: each a link to its order, the customer's name over its grey line. */
const rowsOf = (group: HTMLElement) =>
  within(group)
    .getAllByRole('link')
    .filter((link) => /^\/orders\/(?!new$)/.test(link.getAttribute('href') ?? ''));
/** The card's table, or none. */
const card = () => screen.queryByRole('table', { name: new RegExp(`^${mark} · \\d+$`) });
/** The orders list's rows, the card's and the filters' bar aside. */
const listRows = () =>
  screen
    .getAllByRole('table')
    .filter((one) => !new RegExp(`^${mark}`).test(one.getAttribute('aria-label') ?? ''))
    .flatMap((one) =>
      within(one)
        .getAllByRole('row')
        .filter((row) => !row.hasAttribute('data-band'))
        .slice(1),
    );
// the warehouse's orders, three times over: more than the card's first five
const more: NonNullable<Parameters<typeof openApp>[1]>['override'] = (spied, original) => {
  spied.ordersCopy.mockImplementation(async (day, version) => {
    const read = await original.ordersCopy(day, version);
    if (!read.changed) return read;
    const records = read.data.records.flatMap((doc) =>
      [0, 1, 2].map((n) =>
        n === 0
          ? doc
          : {
              ...doc,
              record: {
                ...doc.record,
                id: `${doc.record.id}-${n}`,
                number: `${doc.record.number}-${n}`,
              },
            },
      ),
    );
    return { ...read, data: { ...read.data, records } };
  });
};

const ready = () => screen.findByRole('heading', { level: 2, name: words.nav.orders });

afterEach(() => atWidth('wide'));

describe('the orders whose turn it is', () => {
  it('whose-turn#3: draws a card above the table of the orders in the viewer’s department’s turn, and the status choice “Đang xử lý” keeps them alone', async () => {
    openApp('/orders', { as: WAREHOUSE, language: 'vi', ownStatuses: 'turns' });
    await ready();
    const yours = await waitFor(() => {
      const found = card();
      expect(found).not.toBeNull();
      return found!;
    });
    // a head row of three names, then the first orders only
    const rows = within(yours).getAllByRole('row').slice(1);
    expect(
      within(yours)
        .getAllByRole('columnheader')
        .map((one) => one.textContent),
    ).toEqual([words.orders.number, words.orders.customer, words.orders.stateHeading]);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(5);
    const total = Number(yours.getAttribute('aria-label')!.split(' · ')[1]);
    // every row of the card stands at the warehouse's status, drawn in its colour (the company's hue 1, by the table's values)
    for (const row of rows) {
      expect(
        within(row).getByText('Chờ kho').closest('[data-status]')?.getAttribute('style'),
      ).toContain(`--badge-bg: ${colourValues('hue-1')!.tint}`);
    }
    expect(rows).toHaveLength(Math.min(5, total));
    // "more" is offered for the rest, and draws them all
    if (total > 5) {
      await user.click(screen.getByRole('button', { name: `Xem thêm ${total - 5}` }));
      await waitFor(() => expect(within(card()!).getAllByRole('row')).toHaveLength(total + 1));
    } else expect(screen.queryByRole('button', { name: /^Xem thêm/ })).toBeNull();

    // the status choice has it first; choosing it keeps those orders, and the card gives way
    const status = await screen.findByRole('combobox', { name: words.orders.filterStatus });
    // (a several-at-once list has no "all" entry: none chosen is all)
    expect((await optionsOf(user, status))[0]).toBe(mark);
    await choose(user, status, mark);
    await waitFor(() => expect(card()).toBeNull());
    const kept = listRows();
    // an urgent order is on top of the list, never in the card (the card holds the others): the list keeps the card's orders and the urgent ones of the turn
    const urgentKept = kept.filter((row) => within(row).queryByText(words.orders.urgent) !== null);
    expect(urgentKept.length).toBeGreaterThan(0);
    expect(kept).toHaveLength(total + urgentKept.length);
    for (const row of kept) expect(within(row).getByText('Chờ kho')).toBeTruthy();
  });

  it('whose-turn#3: the card is cut to its first orders and "more" draws the rest, at both widths', async () => {
    openApp('/orders', { as: WAREHOUSE, language: 'vi', ownStatuses: 'turns', override: more });
    await ready();
    const yours = await waitFor(() => {
      const found = card();
      expect(found).not.toBeNull();
      return found!;
    });
    const total = Number(yours.getAttribute('aria-label')!.split(' · ')[1]);
    expect(total).toBeGreaterThan(5);
    expect(within(yours).getAllByRole('row')).toHaveLength(6);
    await user.click(screen.getByRole('button', { name: `Xem thêm ${total - 5}` }));
    await waitFor(() => expect(within(card()!).getAllByRole('row')).toHaveLength(total + 1));
    expect(screen.queryByRole('button', { name: /^Xem thêm/ })).toBeNull();
  });

  it('whose-turn#3: a card’s number opens the order’s quick view, as the table’s own does', async () => {
    openApp('/orders', { as: WAREHOUSE, language: 'vi', ownStatuses: 'turns' });
    await ready();
    const yours = await waitFor(() => {
      const found = card();
      expect(found).not.toBeNull();
      return found!;
    });
    const link = within(within(yours).getAllByRole('row')[1]).getAllByRole('link')[0];
    await user.click(link);
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('whose-turn#3: draws the same orders as the first group on a phone, none while a word is typed', async () => {
    atWidth('phone');
    openApp('/orders', { as: WAREHOUSE, language: 'vi', ownStatuses: 'turns' });
    const group = await screen.findByRole('region', { name: new RegExp(`^${mark} · \\d+$`) });
    expect(within(group).getAllByText('Chờ kho').length).toBeGreaterThan(0);
    // the urgent orders are the group above it, and are not drawn twice
    const [urgent, first] = screen.getAllByRole('region');
    expect(urgent.getAttribute('aria-label')).toBe(
      words.orders.urgentGroup.replace('{{count}}', '1'),
    );
    expect(first).toBe(group);
    await user.type(await screen.findByLabelText(words.staff.search), 'zzz');
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: new RegExp(`^${mark}`) })).toBeNull(),
    );
  });

  it('whose-turn#3: the phone’s group is cut to its first orders, "more" as its last row draws them all', async () => {
    atWidth('phone');
    openApp('/orders', { as: WAREHOUSE, language: 'vi', ownStatuses: 'turns', override: more });
    const group = await screen.findByRole('region', { name: new RegExp(`^${mark} · \\d+$`) });
    const total = Number(group.getAttribute('aria-label')!.split(' · ')[1]);
    expect(total).toBeGreaterThan(5);
    await user.click(within(group).getByText(`Xem thêm ${total - 5}`));
    await waitFor(() => expect(within(group).queryByText(/^Xem thêm/)).toBeNull());
    expect(rowsOf(group)).toHaveLength(total);
  });

  it('whose-turn#3: a row of the phone’s group opens its order', async () => {
    atWidth('phone');
    openApp('/orders', { as: WAREHOUSE, language: 'vi', ownStatuses: 'turns' });
    const group = await screen.findByRole('region', { name: new RegExp(`^${mark} · \\d+$`) });
    const named = rowsOf(group)[0];
    // the code leads the row's grey line under the customer's name, the first of its parts
    const number = /DH-[\d-]+/.exec(named.textContent ?? '')![0];
    await user.click(named);
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.orders.orderTitle.replace('{{number}}', number),
      }),
    ).toBeTruthy();
  });

  it('whose-turn#3: says nothing of it to a department that holds no turn, the owner with no department, or a company that names none', async () => {
    openApp('/orders', { as: OFFICE, language: 'vi', ownStatuses: 'turns' });
    await ready();
    await screen.findAllByRole('row');
    expect(card()).toBeNull();
    // the choice is offered to a department, even one with nothing now
    expect(
      (
        await optionsOf(
          user,
          await screen.findByRole('combobox', { name: words.orders.filterStatus }),
        )
      )[0],
    ).toBe(mark);
  });

  it('whose-turn#3: offers no choice and no card to the owner, who is in no department', async () => {
    openApp('/orders', { language: 'vi', ownStatuses: 'turns' });
    await ready();
    await screen.findAllByRole('row');
    expect(card()).toBeNull();
    expect(
      await optionsOf(
        user,
        await screen.findByRole('combobox', { name: words.orders.filterStatus }),
      ),
    ).not.toContain(mark);
  });

  it('whose-turn#3: a company that names no turn draws no card, no choice, and reads no staff copy for it', async () => {
    const { api } = openApp('/orders', { as: WAREHOUSE, language: 'vi', ownStatuses: 'warehouse' });
    await ready();
    await screen.findAllByRole('row');
    expect(card()).toBeNull();
    expect(
      await optionsOf(
        user,
        await screen.findByRole('combobox', { name: words.orders.filterStatus }),
      ),
    ).not.toContain(mark);
    expect(api.staffCopy).not.toHaveBeenCalled();
  });
});

describe('a list that is all the viewer’s turn', () => {
  it('draws the card alone, with no empty table under it', async () => {
    const first = openApp('/orders', { as: WAREHOUSE, language: 'vi', ownStatuses: 'turns' });
    await ready();
    const numbers = await waitFor(() => {
      const found = card();
      expect(found).not.toBeNull();
      return within(found!)
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.querySelector('td')!.textContent);
    });
    first.unmount();

    openApp('/orders', {
      as: WAREHOUSE,
      language: 'vi',
      ownStatuses: 'turns',
      override: (spied, original) =>
        spied.ordersCopy.mockImplementation(async (day, version) => {
          const read = await original.ordersCopy(day, version);
          if (!read.changed) return read;
          const records = read.data.records.filter(({ record }) => numbers.includes(record.number));
          return { ...read, data: { ...read.data, records } };
        }),
    });
    await ready();
    await waitFor(() => expect(card()).not.toBeNull());
    expect(listRows()).toHaveLength(0);
    expect(screen.queryByRole('table', { name: words.nav.orders })).toBeNull();
  });
});
