import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { choose, optionsOf } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
/** A person of the warehouse and one of the office; the owner, no person, has no department. */
const [WAREHOUSE, OFFICE] = ['EMP-0004', 'EMP-0002'];
const mark = words.orders.yourTurn;
/** The card's table, or none. */
const card = () => screen.queryByRole('table', { name: new RegExp(`^${mark} · \\d+$`) });
/** The orders list's rows, the card's and the filters' bar aside. */
const listRows = () =>
  screen
    .getAllByRole('table')
    .filter((one) => !new RegExp(`^${mark}`).test(one.getAttribute('aria-label') ?? ''))
    .flatMap((one) => within(one).getAllByRole('row').slice(1));
const ready = () => screen.findByRole('heading', { level: 2, name: words.nav.orders });

afterEach(() => atWidth('wide'));

describe('the orders whose turn it is', () => {
  it('whose-turn#3: draws a card above the table of the orders in the viewer’s department’s turn, and the status choice “Cần bạn xử lý” keeps them alone', async () => {
    openApp('/orders', { as: WAREHOUSE, language: 'vi', ownStatuses: 'turns' });
    await ready();
    const yours = await waitFor(() => {
      const found = card();
      expect(found).not.toBeNull();
      return found!;
    });
    const rows = within(yours).getAllByRole('row');
    expect(rows.length).toBeGreaterThan(0);
    // every row of the card stands at the warehouse's status, drawn in its colour
    for (const row of rows) {
      expect(
        within(row).getByText('Chờ kho').closest('[data-status]')?.getAttribute('style'),
      ).toContain('--credo-dept-1');
    }
    const title = new RegExp(`^${mark} · ${rows.length}$`);
    expect(yours.getAttribute('aria-label')).toMatch(title);

    // the status choice has it first; choosing it keeps those orders, and the card gives way
    const status = await screen.findByRole('combobox', { name: words.orders.filterStatus });
    expect((await optionsOf(user, status)).slice(0, 2)).toEqual([words.staff.pickAll, mark]);
    await choose(user, status, mark);
    await waitFor(() => expect(card()).toBeNull());
    const kept = listRows();
    expect(kept).toHaveLength(rows.length);
    for (const row of kept) expect(within(row).getByText('Chờ kho')).toBeTruthy();
  });

  it('whose-turn#3: draws the same orders as the first group on a phone, none while a word is typed', async () => {
    atWidth('phone');
    openApp('/orders', { as: WAREHOUSE, language: 'vi', ownStatuses: 'turns' });
    const group = await screen.findByRole('region', { name: new RegExp(`^${mark} · \\d+$`) });
    expect(within(group).getAllByText('Chờ kho').length).toBeGreaterThan(0);
    const first = screen.getAllByRole('region')[0];
    expect(first).toBe(group);
    await user.type(await screen.findByLabelText(words.staff.search), 'zzz');
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: new RegExp(`^${mark}`) })).toBeNull(),
    );
  });

  it('whose-turn#3: a row of the phone’s group opens its order', async () => {
    atWidth('phone');
    openApp('/orders', { as: WAREHOUSE, language: 'vi', ownStatuses: 'turns' });
    const group = await screen.findByRole('region', { name: new RegExp(`^${mark} · \\d+$`) });
    const named = within(group).getAllByText(/^\S+ · /)[0];
    const number = named.textContent!.split(' · ')[0];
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
      )[1],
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
