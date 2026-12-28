import { addDays, customerIdOf, DEFAULT_FLOW, isWalkIn, statusWord } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_EMPLOYEES, DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeState, readable } from '../../../tests/address';
import { choose } from '../../../tests/choose';
import { wholeLine } from '../../../tests/deliveries';
import { openApp } from '../../../tests/open';
import { pickDays } from '../../../tests/typeDay';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';
import { customerKeyOf, WALK_IN } from '../../listChoices';
import { deliveriesAddress } from '../../parts/DayDeliveries';
import { SLOW } from '../../../tests/wait';

const words = DICTIONARIES.en;
const LAN = 'EMP-0001';
const user = userEvent.setup({ delay: null });
const flowWord = (status: string) => statusWord(DEFAULT_FLOW, 'request', status, 'en')!;
const today = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY);
const TUNG = 'Võ Thanh Tùng';
const NAM = 'Đặng Hoài Nam';

function Where() {
  return <output aria-label="address">{useLocation().search}</output>;
}
const address = () => screen.getByLabelText('address').textContent ?? '';
const open = (path: string) => openApp(path, { as: LAN, beside: <Where /> });
/** The drivers' names on the cards; a phone's day heading, which starts with its date, is left out. */
const cards = async () =>
  (await screen.findAllByRole('heading', { level: 3 }))
    .map((one) => one.textContent)
    .filter((words) => !/^\d/.test(words));
const count = (driver: string) =>
  screen.getByRole('region', { name: driver }).querySelector('[class*="count"]')?.textContent;
const combo = (name: string) => screen.getByRole('combobox', { name });
const searchBox = () => screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search });

beforeEach(hideByWidthNow);

describe('the delivery notes’ filter bar', () => {
  it('From 768 the search, the statuses, the driver and the customer narrow the notes, “Clear filters” gives them back, and a driver’s count and cash stay those of all their notes', async () => {
    open('/deliveries');
    expect(await cards()).toEqual([TUNG, NAM]);
    await wholeLine();
    const before = count(TUNG);
    expect(before).toContain('3');

    // a status
    await choose(user, combo(words.notesBar.status), flowWord('delivered'));
    await waitFor(() => expect(readable(address())).toBe('?{"s":"delivered"}'));
    expect(await cards()).toEqual([TUNG]);
    expect(count(TUNG)).toBe(before);
    await user.click(screen.getByRole('button', { name: words.staff.filtersClear }));
    expect(await cards()).toEqual([TUNG, NAM]);
    expect(address()).toBe('');

    // the driver, then the customer
    await choose(user, combo(words.notesBar.driver), NAM);
    await waitFor(() => expect(readable(address())).toMatch(/^\?\{"r":"/));
    expect(await cards()).toEqual([NAM]);
    expect(count(NAM)).toContain('2');
    const customer = today.find((one) => one.driver.name === NAM)!.customer.name;
    await choose(user, combo(words.notesBar.customer), customer);
    await waitFor(() => expect(readable(address())).toMatch(/"c":"/));
    expect(within(screen.getByRole('table', { name: NAM })).getAllByRole('row')).toHaveLength(2);
  });

  it('a driver’s cash to bring back, read from the close link, stays the sum of all their notes while a status or a customer narrows the list', async () => {
    open('/deliveries');
    await cards();
    await wholeLine();
    const close = (driver: string) =>
      screen.getByRole('link', { name: words.reconcile.openFor.replace('{{name}}', driver) })
        .textContent;
    const before = close(TUNG);
    expect(before).toMatch(/\d/);

    await choose(user, combo(words.notesBar.status), flowWord('waiting'));
    await waitFor(() => expect(readable(address())).toBe('?{"s":"waiting"}'));
    expect(await cards()).toEqual([TUNG, NAM]);
    expect(within(screen.getByRole('table', { name: TUNG })).getAllByRole('row')).toHaveLength(2);
    expect(close(TUNG)).toBe(before);
  });

  it('a link that names a driver or a customer no note of the day names keeps the choice in its box: by name where the copy is held, by its key where not, “Khách lẻ” for a walk-in', async () => {
    const named = new Set(today.map(({ customer }) => customerIdOf(customer)));
    const other = DEMO_ORDERS.map(({ customer }) => customer).find(
      (one) => !isWalkIn(one) && !named.has(one.id),
    )!;
    // The office (the default person) holds the staff's and the customers' copies.
    const [somebody] = DEMO_EMPLOYEES.filter(
      ({ id }) => !today.some(({ driver }) => driver.id === id),
    );
    openApp(
      `/deliveries?day=${DEMO_TODAY}&f=${encodeState({ r: somebody.id, c: customerKeyOf(other) })}`,
      {
        beside: <Where />,
      },
    );
    expect(await screen.findByText(words.notesBar.noMatch, {}, SLOW)).toBeTruthy();
    const driver = await screen.findByRole<HTMLInputElement>('combobox', {
      name: words.notesBar.driver,
    });
    await waitFor(() => expect(driver.value).toBe(somebody.name));
    await waitFor(() => expect(combo(words.notesBar.customer)).toHaveProperty('value', other.name));
    cleanup();

    open(`/deliveries?day=${DEMO_TODAY}&f=${encodeState({ r: 'EMP-ghost', c: WALK_IN })}`);
    expect(await screen.findByText(words.notesBar.noMatch, {}, SLOW)).toBeTruthy();
    expect(await screen.findByRole('combobox', { name: words.notesBar.driver })).toHaveProperty(
      'value',
      'EMP-ghost',
    );
    expect(combo(words.notesBar.customer)).toHaveProperty('value', words.orders.walkIn);
  });

  it('draws no bar on a day with no note, and keeps it where a link narrows that day', async () => {
    const empty = addDays(DEMO_TODAY, 40);
    open(`/deliveries?day=${empty}`);
    expect(await screen.findByText(words.orders.noNotes, {}, SLOW)).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: words.staff.search })).toBeNull();
    expect(screen.queryByRole('combobox', { name: words.notesBar.status })).toBeNull();
    cleanup();

    open(`/deliveries?day=${empty}&f=${encodeState({ s: 'delivered' })}`);
    expect(await screen.findByText(words.orders.noNotes, {}, SLOW)).toBeTruthy();
    expect(screen.getByRole('button', { name: words.staff.filtersClear })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: words.notesBar.driver })).toBeNull();
    expect(screen.queryByRole('combobox', { name: words.notesBar.customer })).toBeNull();
  });

  it('on a phone a day with no note keeps the search row and “Lọc”, and the act of the empty day opens “Lọc” on its days section, where a preset and “Show notes” change the days with the narrowing', async () => {
    atWidth('phone');
    open(`/deliveries?day=${addDays(DEMO_TODAY, 40)}`);
    expect(await screen.findByText(words.orders.noNotes, {}, SLOW)).toBeTruthy();
    expect(searchBox()).toBeTruthy();
    // no range row of its own on a phone
    expect(screen.queryByLabelText(words.orders.sendDay)).toBeNull();
    await user.click(screen.getByRole('button', { name: words.orders.pickOtherDay }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getAllByRole('heading', { level: 3 })[0].textContent).toBe(
      words.notesBar.days,
    );
    // the draft names other days than the list holds: no count is told
    await user.click(within(sheet).getByRole('radio', { name: words.fields.presetToday }));
    await user.click(within(sheet).getByRole('checkbox', { name: flowWord('delivered') }));
    await user.click(within(sheet).getByRole('button', { name: words.notesBar.filterShowDays }));
    await waitFor(() => expect(address()).toContain(`day=${DEMO_TODAY}`));
    expect(address()).not.toContain('to=');
    expect(readable(address())).toContain('"s":"delivered"');
    expect(await cards()).toEqual([TUNG]);
  });

  it('on a phone the days chosen as a week write both ends, and “Clear filters” leaves the days as they are', async () => {
    atWidth('phone');
    open(`/deliveries?day=${addDays(DEMO_TODAY, 40)}`);
    await screen.findByText(words.orders.noNotes, {}, SLOW);
    await user.click(screen.getByRole('button', { name: new RegExp(words.staff.filterButton) }));
    let sheet = await screen.findByRole('dialog');
    await user.click(within(sheet).getByRole('radio', { name: words.fields.presetThisWeek }));
    await user.click(within(sheet).getByRole('button', { name: words.notesBar.filterShowDays }));
    await waitFor(() => expect(address()).toContain('to='));

    await user.click(screen.getByRole('button', { name: new RegExp(words.staff.filterButton) }));
    sheet = await screen.findByRole('dialog');
    await user.click(within(sheet).getByRole('button', { name: words.staff.filtersClear }));
    // the week is still the draft: its notes are counted, not the "Show notes" of days that are not the list's
    const show = within(sheet).getByRole('button', {
      name: new RegExp(`^${words.notesBar.filterShow.replace('{{count}}', '\\d+')}$`),
    });
    await user.click(show);
    expect(address()).toContain('to=');
  });

  it('on a phone the drawer of a narrowed day with no note holds the statuses alone, and shows no note to apply', async () => {
    atWidth('phone');
    open(`/deliveries?day=${addDays(DEMO_TODAY, 40)}&f=${encodeState({ s: 'delivered' })}`);
    expect(await screen.findByText(words.orders.noNotes, {}, SLOW)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: new RegExp(words.staff.filterButton) }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(words.notesBar.status)).toBeTruthy();
    expect(within(sheet).queryByText(words.notesBar.driver)).toBeNull();
    expect(within(sheet).queryByText(words.notesBar.customer)).toBeNull();
    expect(
      within(sheet).getByRole<HTMLButtonElement>('button', { name: words.notesBar.filterNone })
        .disabled,
    ).toBe(true);
  });

  it('draws a driver’s card only where a note of theirs is kept, the statuses counted as “2 statuses” and a search by customer name', async () => {
    open('/deliveries');
    await cards();
    await user.click(combo(words.notesBar.status));
    await user.click(await screen.findByRole('option', { name: flowWord('delivered') }));
    await user.click(await screen.findByRole('option', { name: flowWord('waiting') }));
    expect(screen.getByText(words.notesBar.statusCount.replace('{{count}}', '2'))).toBeTruthy();
    expect(await cards()).toEqual([TUNG, NAM]);
    await user.click(screen.getByRole('button', { name: words.staff.filtersClear }));

    const name = today.find((one) => one.driver.name === NAM)!.customer.name;
    await user.type(searchBox(), `${name}{Enter}`);
    expect(await cards()).toEqual([NAM]);
    await user.clear(searchBox());
    await user.type(searchBox(), 'zzzz{Enter}');
    // a search alone says the words searched
    expect(
      await screen.findByText(words.staff.noMatchSearch.replace('{{q}}', 'zzzz')),
    ).toBeTruthy();
  });

  it('keeps the days across a narrowing and the narrowing across a change of days, and an old `?day=` link opens with none', async () => {
    const first = addDays(DEMO_TODAY, -6);
    open(deliveriesAddress(first, DEMO_TODAY));
    await screen.findByLabelText(words.orders.sendDay);
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.notesBar.driver }, SLOW),
      NAM,
    );
    await waitFor(() => expect(address()).toContain('f='));
    expect(address()).toContain(`day=${first}`);
    expect(address()).toContain(`to=${DEMO_TODAY}`);
    const narrowed = new URLSearchParams(address()).get('f');

    await pickDays(
      screen.getByLabelText(words.orders.sendDay),
      addDays(DEMO_TODAY, -3),
      DEMO_TODAY,
      'en',
    );
    await waitFor(() => expect(address()).toContain(`day=${addDays(DEMO_TODAY, -3)}`));
    expect(new URLSearchParams(address()).get('f')).toBe(narrowed);
  });

  it('an old `?day=` link with no narrowing draws every driver', async () => {
    open(`/deliveries?day=${DEMO_TODAY}`);
    expect(await cards()).toEqual([TUNG, NAM]);
    expect(address()).toBe(`?day=${DEMO_TODAY}`);
  });

  it('opens a link’s narrowing as it was, and the link icon copies the page’s address', async () => {
    const copy = vi.spyOn(navigator.clipboard, 'writeText');
    open(`/deliveries?day=${DEMO_TODAY}&f=${encodeState({ s: 'delivered' })}`);
    expect(await cards()).toEqual([TUNG]);
    await user.click(screen.getByRole('button', { name: words.staff.filterLink }));
    // The address the router holds: the days and the narrowing both.
    const copied = new URL(copy.mock.calls[0][0]);
    expect(copied.searchParams.get('f')).toBe(encodeState({ s: 'delivered' }));
    expect(copied.searchParams.get('day')).toBe(DEMO_TODAY);
    expect(copied.pathname).toBe('/deliveries');
  });

  it('on a phone the drawer holds the statuses, the drivers and the customers, and “Show N notes” applies them', async () => {
    atWidth('phone');
    open('/deliveries');
    await screen.findByText(today[0].number, {}, SLOW);
    expect(searchBox()).toBeTruthy();
    await user.click(screen.getByRole('button', { name: new RegExp(words.staff.filterButton) }));
    const sheet = await screen.findByRole('dialog');
    for (const name of [words.notesBar.status, words.notesBar.driver, words.notesBar.customer]) {
      expect(within(sheet).getByText(name)).toBeTruthy();
    }
    await user.click(within(sheet).getByRole('radio', { name: NAM }));
    const shown = await screen.findByRole('button', {
      name: words.notesBar.filterShow.replace('{{count}}', '2'),
    });
    await user.click(shown);
    await waitFor(() => expect(readable(address())).toMatch(/^\?\{"r":"/));
    expect(screen.queryByText(today.find((one) => one.driver.name === TUNG)!.number)).toBeNull();
  });

  it('a company with its own steps finds a note by its step’s word and chooses among its steps', async () => {
    openApp('/deliveries', { as: LAN, ownStatuses: true });
    await cards();
    await user.type(searchBox(), 'pick{Enter}');
    await waitFor(() =>
      expect(within(screen.getByRole('table', { name: TUNG })).getAllByRole('row')).toHaveLength(2),
    );
    await user.clear(searchBox());
    await user.type(searchBox(), '{Enter}');
    await choose(user, combo(words.notesBar.status), 'On its way');
    expect(await screen.findByText(words.notesBar.noMatch)).toBeTruthy();
  });
});
