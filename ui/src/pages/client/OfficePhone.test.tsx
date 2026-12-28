import {
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
} from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addDays, driverDay } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { deliveriesAddress } from '../../parts/DayDeliveries';
import { changeRequests, wholeLine } from '../../../tests/deliveries';
import { openApp, person } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { shownDay } from '../../day';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
/** A way back to the list: the menu names the same list, so the link of the page is the one outside the navigation. */
const backLink = async (name: string) =>
  (await screen.findAllByRole('link', { name })).find((link) => !link.closest('nav'))!;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const TUNG = person('EMP-0005');
const money = (amount: number) =>
  words.orders.money.replace('{{amount}}', new Intl.NumberFormat('en').format(amount));
const heading = (name: string | RegExp, level = 2) => screen.findByRole('heading', { level, name });
const today = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY);
const request = today.find((one) => one.driver.id === TUNG.id && one.state === 'delivered')!;
const waiting = today.find((one) => one.driver.id === TUNG.id && one.state !== 'delivered')!;
const NAM = person('EMP-0006');
const countOf = (who: { id: string }) => today.filter((one) => one.driver.id === who.id).length;
// The gap the data set leaves on yesterday's closed day, as Reconcile.test.tsx reads it.
const GAP = 20_000;
/** A phone's row: its customer's name for its name, its code first on the grey line under it. */
const rowOf = (name: string, code = '') =>
  screen.findByRole('button', { name, description: new RegExp(`^${code}`) });

/** A request's row on a phone is one link: the customer over the number, the total and the badge. */
const noteRowOf = (name: string, code: string) =>
  waitFor(() => {
    const found = screen
      .getAllByRole('link')
      .find((one) => one.textContent.includes(name) && one.textContent.includes(code));
    expect(found).toBeTruthy();
    return found!;
  });

/** An order's row on a phone is one link: its name, then the grey line with its number. */
const orderRowOf = async (name: string, code: string) =>
  (await screen.findAllByRole('link')).find(
    (one) => one.textContent.startsWith(name) && one.textContent.includes(code),
  )!;

describe('the office’s tables on a phone', () => {
  it('On a phone the day’s requests are one group a driver, headed by the driver’s name and the count of their requests, with no table and no bordered card', async () => {
    atWidth('phone');
    openApp('/deliveries', { as: LAN });

    // the count, like a sum, waits for every day to be read
    await wholeLine();
    const groups = await screen.findAllByRole('heading', { level: 3 });
    // the day's own heading stands over the drivers'
    expect(groups.map((one) => one.textContent)).toEqual([
      `${shownDay(DEMO_TODAY, 'en')} · ${today.length}`,
      TUNG.name,
      NAM.name,
    ]);
    // the count stands beside the name, not in it
    for (const who of [TUNG, NAM]) {
      const card = screen.getByRole('region', { name: who.name });
      expect(
        within(card).getByText(words.orders.notesOf.replace('{{n}}', String(countOf(who)))),
      ).toBeTruthy();
    }
    expect(
      await screen.findByRole('heading', { level: 2, name: words.nav.deliveries }),
    ).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    // each group opens its driver's day by the close row inside it
    expect(
      screen
        .getByRole('link', { name: words.reconcile.openFor.replace('{{name}}', TUNG.name) })
        .getAttribute('href'),
    ).toBe(`/deliveries/${DEMO_TODAY}/drivers/${TUNG.id}`);
  });

  it('A group’s first row is the driver’s day, saying the cash to bring back; a press opens that driver’s day', async () => {
    atWidth('phone');
    openApp('/deliveries', { as: LAN });

    await wholeLine();
    const group = await screen.findByRole('region', { name: TUNG.name });
    // the card's head names the driver; the day's row is the first under it, before any note
    const first = within(group).getAllByRole('link')[1];
    expect(first.getAttribute('href')).toBe(`/deliveries/${DEMO_TODAY}/drivers/${TUNG.id}`);
    expect(first.textContent).toContain(words.reconcile.open);
    expect(first.textContent).toContain(words.orders.collectTotal);
    expect(first.textContent).toContain(money(driverDay(today, TUNG.id).toCollect));
    await user.click(first);
    expect(await heading(words.reconcile.open)).toBeTruthy();
    expect(
      await screen.findByText(words.reconcile.deliveredHead.replace('{{n}}', '1')),
    ).toBeTruthy();
    // whose day it is: the driver's name, a link for who may open staff, then the day
    const whose = await screen.findByRole('link', { name: TUNG.name });
    expect(whose.parentElement!.textContent).toMatch(new RegExp(`^${TUNG.name}\\s· .`));
  });

  it('A closed day’s row says it is reconciled, and the gap', async () => {
    atWidth('phone');
    const yesterday = addDays(DEMO_TODAY, -1);
    const driverName = DEMO_DELIVERIES.find((one) => one.day === yesterday)!.driver.name;
    openApp(deliveriesAddress(yesterday), { as: LAN });

    const group = await screen.findByRole('region', { name: driverName });
    const first = within(group).getAllByRole('link')[1];
    expect(first.textContent).toContain(words.reconcile.rowClosedAt.split(' {{')[0]);
    expect(first.textContent).toContain(words.reconcile.rowShort.replace('{{amount}}', money(GAP)));
  });

  it('A request’s row says its total alone and its state as its tag; a press opens the request', async () => {
    atWidth('phone');
    openApp('/deliveries', {
      as: LAN,
      override: (spied, original) =>
        changeRequests(spied, original, (one) => ({
          ...one,
          customer: { ...one.customer, extra: { address: 'Somewhere 1' } },
        })),
    });

    const row = await noteRowOf(request.customer.name, request.number);
    expect(row.textContent).toContain(money(request.total!));
    expect(row.textContent).not.toContain('Somewhere 1');
    expect(within(row).getByText(words.orders.state.delivered)).toBeTruthy();
    await user.click(row);
    expect(
      await heading(words.orders.requestTitle.replace('{{number}}', request.number)),
    ).toBeTruthy();
  });

  it('the orders are rows, an order’s number and customer, its total and day, its state, a press opening the order', async () => {
    atWidth('phone');
    openApp('/orders', { as: LAN });

    const order = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
    const row = await waitFor(async () => {
      const found = await orderRowOf(order.customer.name, order.number);
      expect(found).toBeTruthy();
      return found;
    });
    expect(screen.queryByRole('table')).toBeNull();
    await user.click(row);
    expect(await heading(words.orders.orderTitle.replace('{{number}}', order.number))).toBeTruthy();
  });

  it('the customers and the products are rows, a name and its next two columns, a press opening the record’s page', async () => {
    atWidth('phone');
    const first = openApp('/customers');

    const customer = DEMO_CUSTOMERS[0];
    const row = await rowOf(customer.name);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getAllByText(new RegExp(`^${customer.code} · `)).length).toBeGreaterThan(0);
    await user.click(row);
    expect(await backLink(words.lists.customers.back)).toBeTruthy();
    first.unmount();

    openApp('/products');
    const product = DEMO_PRODUCTS[0];
    await rowOf(product.name);
    expect(
      screen.getAllByText(new RegExp(`^${product.code} · .*/${product.unit}$`)).length,
    ).toBeGreaterThan(0);
  });

  it('a driver’s day draws its requests as rows, the sum to collect under the delivered ones, a press opening the request; the waiting ones have no total', async () => {
    atWidth('phone');
    openApp(`/deliveries/${DEMO_TODAY}/drivers/${TUNG.id}`, { as: LAN });

    // the rows are open in their cards, each one a link
    const row = await noteRowOf(request.customer.name, request.number);
    expect(screen.queryByRole('table')).toBeNull();
    // the sum to collect stands in the money card, beside the delivered row's own total
    await wholeLine();
    expect(screen.getAllByText(money(request.total!))).toHaveLength(2);
    const waitingRow = await noteRowOf(waiting.customer.name, waiting.number);
    expect(waitingRow.textContent).not.toContain(money(waiting.total!));
    await user.click(row);
    expect(
      await heading(words.orders.requestTitle.replace('{{number}}', request.number)),
    ).toBeTruthy();
  });
});
