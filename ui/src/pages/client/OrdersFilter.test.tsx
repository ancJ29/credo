import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { paymentShown, paymentStateOf } from '@credo/shared';
import { Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { encodeState, readable } from '../../../tests/address';
import { choose } from '../../../tests/choose';
import { draw } from '../../../tests/render';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';
import { createListKeep } from '../../listKeep';
import { sceneParts } from '../../scene';
import { OrdersPage } from './OrdersPage';
import { SLOW } from '../../../tests/wait';

const words = DICTIONARIES.en;
const root = { name: 'root', root: true, permissions: {} };
const user = userEvent.setup({ delay: null });
/** The data set's nth order's code, in the order they were made. */
const ord = (n: number) => DEMO_ORDERS[n - 1].number;
/** The day after the demo's today: the demo's orders for its today are late then. */
const NEXT_DAY = '2026-11-05';

function Probe() {
  return <output aria-label="address">{useLocation().search}</output>;
}
const address = () => screen.getByLabelText('address').textContent;

/** The orders page as the app routes it at `path`, the page's today being `today`. */
function drawn(path: string, today = DEMO_TODAY, lists?: ReturnType<typeof createListKeep>) {
  const { api, shrink } = sceneParts({ language: 'en' });
  const props = {
    api,
    user: root,
    onSignedOut: () => {},
    onForbidden: () => {},
    today: () => today,
    shrink,
    lists,
  };
  return draw(
    <>
      <Routes>
        <Route path="/orders" element={<OrdersPage {...props} />} />
        <Route path="/orders/:id" element={<p>an order opened</p>} />
      </Routes>
      <Probe />
    </>,
    'en',
    path,
  );
}

/** The numbers of the table's rows. */
const numbers = () =>
  screen
    .getAllByRole('row')
    .filter((row) => !row.hasAttribute('data-band'))
    .slice(1)
    .map((row) => row.querySelector('td')?.textContent);
/** The row of the table that holds this number, as the cells say it. */
const rowOf = (number: string) =>
  screen.getAllByRole('row').find((row) => row.querySelector('td')?.textContent === number)!;
/** A phone's rows by the number each names: the whole row is a link to its order, the code leading the grey line under the customer's name. */
const phoneRows = () =>
  screen
    .getAllByRole('link')
    .filter((link) => /^\/orders\/(?!new$)/.test(link.getAttribute('href') ?? ''))
    .map((link) => /DH-[\d-]+/.exec(link.textContent ?? '')?.[0]);
const drawer = () =>
  user.click(screen.getByRole('button', { name: new RegExp(words.staff.filterButton) }));
const more = () =>
  user.click(screen.getByRole('button', { name: new RegExp(`^${words.staff.filterMore}`) }));
const show = (count: number) =>
  screen.findByRole('button', {
    name: words.orders.filterShow.replace('{{count}}', String(count)),
  });

describe('the orders’ marks and filters', () => {
  beforeEach(hideByWidthNow);

  it('order-marks#2: from a tablet’s width the table says “Urgent” on a waiting delivery for the day it was given and “Late” once its day is past, each after the status chip', async () => {
    atWidth('wide');
    drawn('/orders');
    await screen.findByText(ord(16), {}, SLOW);
    expect(within(rowOf(ord(13))).getByText(words.orders.urgent)).toBeTruthy();
    expect(within(rowOf(ord(13))).queryByText(words.orders.late)).toBeNull();
    expect(within(rowOf(ord(16))).queryByText(words.orders.urgent)).toBeNull();
    expect(within(rowOf(ord(10))).queryByText(words.orders.urgent)).toBeNull();
    expect(within(screen.getByRole('table')).queryByText(words.orders.late)).toBeNull();
  });

  it('order-marks#1: a day later the same orders are late, “Urgent” goes with the day it was given, and a late one is late whatever its sort', async () => {
    atWidth('wide');
    drawn('/orders', NEXT_DAY);
    await screen.findByText(ord(16), {}, SLOW);
    for (const number of [ord(10), ord(11), ord(13)]) {
      expect(within(rowOf(number)).getByText(words.orders.late)).toBeTruthy();
    }
    expect(within(rowOf(ord(16))).queryByText(words.orders.late)).toBeNull();
    expect(within(rowOf(ord(13))).getByText(words.orders.urgent)).toBeTruthy();
  });

  it('payments: from a tablet’s width the payment select keeps the orders in the state chosen (the data set holds some paid and part paid), writes the address’s p, and “Clear filters” takes it off', async () => {
    atWidth('wide');
    drawn('/orders', NEXT_DAY);
    await screen.findByText(ord(16), {}, SLOW);
    const shown = numbers();
    const all = shown.length;
    await more();
    const select = () => screen.getByRole('combobox', { name: words.payments.filter });
    const inState = (...states: string[]) =>
      DEMO_ORDERS.filter(
        (one) =>
          shown.includes(one.number) && paymentShown(one) && states.includes(paymentStateOf(one)),
      )
        .map((one) => one.number)
        .sort();

    await choose(user, select(), words.payments.state.unpaid);
    expect(numbers().length).toBeGreaterThan(0);
    expect(numbers().length).toBeLessThan(all);
    expect(readable(address())).toBe('?{"p":"unpaid"}');
    expect(numbers().sort()).toEqual(inState('unpaid'));
    // the list stays open for another: the paid ones join the unpaid ones
    const unpaid = numbers().length;
    expect(inState('paid').length).toBeGreaterThan(0);
    await user.click(await screen.findByRole('option', { name: words.payments.state.paid }));
    await waitFor(() => expect(readable(address())).toBe('?{"p":["unpaid","paid"]}'));
    await waitFor(() => expect(numbers().sort()).toEqual(inState('unpaid', 'paid')));
    expect(numbers().length).toBeGreaterThan(unpaid);

    await user.click(screen.getByRole('button', { name: words.staff.filtersClear }));
    await waitFor(() => expect(numbers()).toHaveLength(all));
    expect(address()).toBe('');
  });

  it('order-marks#3: from a tablet’s width the bar’s status select and the switches of “More” narrow by status, late and urgent, write the address’s f, and “Clear filters” takes them off', async () => {
    atWidth('wide');
    drawn('/orders', NEXT_DAY);
    await screen.findByText(ord(16), {}, SLOW);
    const all = numbers().length;

    await more();
    await user.click(screen.getByRole('switch', { name: words.orders.onlyLate }));
    await waitFor(() => expect(numbers().sort()).toEqual([ord(10), ord(11), ord(13)]));
    expect(readable(address())).toBe('?{"l":1}');

    await user.click(screen.getByRole('switch', { name: words.orders.onlyUrgent }));
    await waitFor(() => expect(numbers()).toEqual([ord(13)]));
    expect(readable(address())).toBe('?{"l":1,"u":1}');

    await user.click(screen.getByRole('button', { name: words.staff.filtersClear }));
    await waitFor(() => expect(numbers()).toHaveLength(all));
    expect(address()).toBe('');

    const status = () => screen.getByRole('combobox', { name: words.orders.filterStatus });
    await choose(user, status(), words.orders.state.draft);
    expect(numbers().length).toBeLessThan(all);
    expect(readable(address())).toBe('?{"s":"draft"}');
    const draftOnly = numbers().length;
    // the list stays open for another: both together keep an order that has either
    await user.click(await screen.findByRole('option', { name: 'New' }));
    await waitFor(() => expect(numbers().length).toBeGreaterThan(draftOnly));
    expect(readable(address())).toBe('?{"s":["draft","confirmed"]}');
    // pressing a chosen one again takes it off
    await user.click(await screen.findByRole('option', { name: 'New' }));
    await waitFor(() => expect(numbers()).toHaveLength(draftOnly));
    expect(readable(address())).toBe('?{"s":"draft"}');
  });

  it('filter-bar: the delivery day range of “More” keeps the orders whose delivery is on the days, a preset pressed again clears it, and the old day links still read', async () => {
    atWidth('wide');
    drawn('/orders');
    await screen.findByText(ord(16), {}, SLOW);
    await more();
    // the three ranges' “Today” presets, in the order of the popover: the order’s date, the delivery day, the planned day
    const today = () => screen.getAllByRole('button', { name: words.fields.presetToday });
    await user.click(today()[1]);
    // the delivered one of today stands in today's too
    await waitFor(() => expect(numbers().sort()).toEqual([ord(10), ord(11), ord(12), ord(13)]));
    expect(readable(address())).toBe(`?{"y":"${DEMO_TODAY}..${DEMO_TODAY}"}`);
    await user.click(today()[1]);
    await waitFor(() => expect(numbers().length).toBeGreaterThan(4));
    expect(address()).toBe('');
  });

  it('filter-bar: an old link’s d reads as the switches and the delivery day of its time', async () => {
    atWidth('wide');
    drawn(`/orders?f=${encodeState({ d: 'tomorrow' })}`);
    await screen.findByText(ord(16), {}, SLOW);
    expect(numbers()).toEqual([ord(16)]);
  });

  it('the bar’s boxes each say what they filter while none is chosen: the status and the driver in the row', async () => {
    atWidth('wide');
    drawn('/orders');
    await screen.findByText(ord(16), {}, SLOW);
    expect(
      screen.getByRole('combobox', { name: words.orders.filterStatus }).getAttribute('placeholder'),
    ).toBe(words.orders.barAllStatus);
    expect(
      screen.getAllByRole('combobox', { name: words.orders.driver })[0].getAttribute('value'),
    ).toBe(words.orders.barAllDriver);
  });

  it('order-marks#3: a link’s filters open the list narrowed', async () => {
    atWidth('wide');
    drawn(`/orders?f=${encodeState({ u: 1 })}`);
    await screen.findByText(ord(13), {}, SLOW);
    expect(numbers()).toEqual([ord(13)]);
  });

  it('order-marks#3: on a phone one “Filter” button beside the search opens a drawer with the three groups, counts what a draft keeps, applies it and keeps it across a reload', async () => {
    const store = new Map<string, string>();
    const lists = () =>
      createListKeep(
        {
          getItem: (key) => store.get(key) ?? null,
          setItem: (key, value) => void store.set(key, value),
          removeItem: (key) => void store.delete(key),
        },
        () => 1000,
        { client: 'minh-phat', person: 'root' },
      );
    atWidth('phone');
    const first = drawn('/orders', NEXT_DAY, lists());
    await screen.findByRole('link', { name: new RegExp(ord(16)) }, SLOW);
    const all = phoneRows().length;
    expect(screen.getByRole('textbox', { name: words.staff.search })).toBeTruthy();
    expect(screen.getAllByText(words.orders.late)).toHaveLength(3);

    await drawer();
    expect(screen.getByRole('heading', { name: words.orders.filterStatus })).toBeTruthy();
    expect(screen.getByRole('heading', { name: words.orders.filterDay })).toBeTruthy();
    expect(screen.getByRole('heading', { name: words.orders.filterOnly })).toBeTruthy();
    await user.click(screen.getByRole('checkbox', { name: words.orders.onlyLate }));
    await show(3);
    await user.click(screen.getByRole('checkbox', { name: words.orders.onlyUrgent }));
    await user.click(await show(1));
    await waitFor(() => expect(phoneRows()).toEqual([ord(13)]));
    expect(readable(address())).toBe('?{"l":1,"u":1}');
    first.unmount();

    atWidth('phone');
    drawn('/orders', NEXT_DAY, lists());
    await waitFor(() => expect(phoneRows()).toEqual([ord(13)]), SLOW);

    await drawer();
    await user.click(screen.getByRole('button', { name: words.staff.filtersClear }));
    await user.click(await screen.findByRole('button', { name: new RegExp(`${all}`) }));
    await waitFor(() => expect(phoneRows()).toHaveLength(all));
    expect(address()).toBe('');
  });

  it('on a phone a status chip under the search keeps the orders of that status alone, each chip counting what it keeps, and “All” gives every order back', async () => {
    atWidth('phone');
    drawn('/orders');
    await screen.findByRole('link', { name: new RegExp(ord(16)) }, SLOW);
    const chips = () =>
      within(screen.getByRole('group', { name: words.orders.chipsLabel })).getAllByRole('button');
    const all = phoneRows().length;
    expect(chips()[0].getAttribute('aria-pressed')).toBe('true');
    expect(chips()[0].textContent).toBe(`${words.orders.chipAll}${all}`);

    const [, chip] = chips();
    const kept = Number(chip.querySelector('span:last-child')!.textContent);
    expect(kept).toBeGreaterThan(0);
    await user.click(chip);
    await waitFor(() => expect(phoneRows()).toHaveLength(kept));
    expect(chips()[1].getAttribute('aria-pressed')).toBe('true');
    expect(address()).not.toBe('');

    await user.click(chips()[0]);
    await waitFor(() => expect(phoneRows()).toHaveLength(all));
    expect(address()).toBe('');
  });
  it('ui-filtered-chips: on a phone the status chips are gone while the drawer holds a filter, back after “Clear filters”, and a search alone keeps them', async () => {
    atWidth('phone');
    drawn('/orders', NEXT_DAY);
    await screen.findByRole('link', { name: new RegExp(ord(16)) }, SLOW);
    const chips = () => screen.queryByRole('group', { name: words.orders.chipsLabel });
    expect(chips()).not.toBeNull();

    await user.type(screen.getByRole('textbox', { name: words.staff.search }), 'DH');
    await waitFor(() => expect(address()).not.toBe(''));
    expect(chips()).not.toBeNull();
    await user.clear(screen.getByRole('textbox', { name: words.staff.search }));
    await waitFor(() => expect(address()).toBe(''));

    await drawer();
    await user.click(screen.getByRole('checkbox', { name: words.orders.onlyLate }));
    await user.click(await show(3));
    await waitFor(() => expect(chips()).toBeNull());

    await drawer();
    await user.click(screen.getByRole('button', { name: words.staff.filtersClear }));
    await user.click(await screen.findByRole('button', { name: /^Show \d+/ }));
    await waitFor(() => expect(chips()).not.toBeNull());
  });
});

describe('the phone’s drawer once its draft names days the list has not read', () => {
  it('tells no count, and offers no driver of the old days to a person who may not read the staff', async () => {
    atWidth('phone');
    const { api, shrink } = sceneParts({ language: 'en' });
    const viewer = { name: 'An', root: false, permissions: { 'orders.canView': true } };
    draw(
      <OrdersPage
        api={api}
        user={viewer}
        onSignedOut={() => {}}
        onForbidden={() => {}}
        today={() => DEMO_TODAY}
        shrink={shrink}
      />,
      'en',
      '/orders',
    );
    await screen.findByText(new RegExp(ord(16)), {}, SLOW);
    await drawer();
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByRole('heading', { name: words.orders.driver })).toBeTruthy();

    await user.click(within(sheet).getAllByRole('radio', { name: words.fields.presetLastWeek })[0]);
    expect(within(sheet).queryByRole('heading', { name: words.orders.driver })).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: words.orders.filterShowDays }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('opened while the orders are still being read, takes the sections that come with them', async () => {
    atWidth('phone');
    const { api, shrink } = sceneParts({ language: 'en' });
    const read = api.ordersCopy.bind(api);
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    api.ordersCopy = (day, version) => held.then(() => read(day, version));
    draw(
      <OrdersPage
        api={api}
        user={root}
        onSignedOut={() => {}}
        onForbidden={() => {}}
        today={() => DEMO_TODAY}
        shrink={shrink}
      />,
      'en',
      '/orders',
    );
    await screen.findByRole('button', { name: new RegExp(words.staff.filterButton) });
    await drawer();
    const sheet = await screen.findByRole('dialog');
    const payment = { name: words.payments.filter };
    expect(within(sheet).queryByRole('heading', payment)).toBeNull();

    answer();
    await within(sheet).findByRole('heading', payment, SLOW);
    const unpaid = within(sheet).getByRole('checkbox', { name: words.payments.state.unpaid });
    await user.click(unpaid);
    expect(unpaid.getAttribute('aria-checked')).toBe('true');
  });
});
