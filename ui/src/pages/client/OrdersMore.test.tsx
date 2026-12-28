import {
  DEMO_CUSTOMERS,
  DEMO_EMPLOYEES,
  DEMO_ORDERS,
  DEMO_TODAY,
  demoId,
} from '@credo/shared/demo';
import { addDays, type Order, ORDER_LIST_DAYS } from '@credo/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeState, readable } from '../../../tests/address';
import { choose } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { holdOrders, orderDaysRead } from '../../../tests/orders';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';
import { MOST_WEEKS } from '../../orders';
import { SLOW } from '../../../tests/wait';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
function Probe() {
  return <output aria-label="address">{useLocation().search}</output>;
}
const address = () => screen.getByLabelText('address').textContent;
/** The numbers of the table's rows. */
const numbers = () =>
  screen
    .getAllByRole('row')
    .filter((row) => !row.hasAttribute('data-band'))
    .slice(1)
    .map((row) => row.querySelector('td')?.textContent);
const more = () =>
  user.click(screen.getByRole('button', { name: new RegExp(`^${words.staff.filterMore}`) }));
const clearAll = () => user.click(screen.getByRole('button', { name: words.staff.filtersClear }));

/** The first orders of today made into the cases the filters tell apart: one handed over at the counter, one sent with a carrier, one for a walk-in buyer, one dated a week back and planned for the day after. */
const cases = (): Order[] => {
  const made = DEMO_ORDERS.filter(({ day }) => day === DEMO_TODAY).map((order, n) => ({
    ...order,
    id: demoId(9100 + n),
    number: `DH-MORE-${n + 1}`,
  })) as Order[];
  const [c, d] = made.filter(({ request }) => request);
  const [a, b] = made.filter((order) => order !== c && order !== d);
  return [
    { ...a, request: null, outside: { how: 'counter' } },
    { ...b, request: null, outside: { how: 'carrier', carrier: 'Viettel' } },
    { ...c, customer: { walkIn: true, name: 'Anh Bảy', extra: {} } },
    { ...d, orderedOn: addDays(DEMO_TODAY, -6), deliverOn: addDays(DEMO_TODAY, 3) },
  ] as Order[];
};

describe('the orders’ filters of “More”', () => {
  beforeEach(hideByWidthNow);

  it('filter-bar: the driver of the row and the customer of “More” keep their orders, each written in the address, and “Clear filters” takes both off', async () => {
    atWidth('wide');
    openApp('/orders', { beside: <Probe /> });
    await screen.findByText(DEMO_ORDERS[15].number, {}, SLOW);
    const shown = numbers();
    const driver = DEMO_ORDERS.find(({ request }) => request)!.request!.driver;
    const byDriver = DEMO_ORDERS.filter(
      ({ request, number }) => request?.driver.id === driver.id && shown.includes(number),
    ).map(({ number }) => number);
    await choose(
      user,
      screen.getAllByRole('combobox', { name: words.orders.driver })[0],
      driver.name,
    );
    await waitFor(() => expect(numbers().sort()).toEqual(byDriver.sort()));
    expect(readable(address())).toBe(`?{"v":"${driver.id}"}`);

    await clearAll();
    await waitFor(() => expect(numbers()).toHaveLength(shown.length));
    const { customer } = DEMO_ORDERS.find(({ customer: one }) => 'id' in one)! as {
      customer: { id: string; name: string };
    };
    const byCustomer = DEMO_ORDERS.filter(
      ({ customer: one, number }) =>
        'id' in one && one.id === customer.id && shown.includes(number),
    ).map(({ number }) => number);
    await more();
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.customer }),
      customer.name,
    );
    await waitFor(() => expect(numbers().sort()).toEqual(byCustomer.sort()));
    expect(readable(address())).toBe(`?{"c":"${customer.id}"}`);
    await clearAll();
    await waitFor(() => expect(numbers()).toHaveLength(shown.length));
    expect(address()).toBe('');
  });

  it('filter-bar: the way of delivery and the walk-in buyer keep what they name', async () => {
    atWidth('wide');
    const orders = cases();
    openApp('/orders', { beside: <Probe />, override: (spied) => holdOrders(spied, orders) });
    await screen.findByText(orders[0].number, {}, SLOW);
    expect(numbers()).toHaveLength(4);
    await more();
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.filterWay }),
      words.orders.outsideCarrier,
    );
    await waitFor(() => expect(numbers()).toEqual([orders[1].number]));
    expect(readable(address())).toBe('?{"h":"carrier"}');
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.filterWay }),
      words.orders.wayCompany,
    );
    await waitFor(() =>
      expect(numbers().sort()).toEqual([orders[2].number, orders[3].number].sort()),
    );

    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.filterWay }),
      words.orders.barAllWay,
    );
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.customer }),
      words.orders.walkIn,
    );
    await waitFor(() => expect(numbers()).toEqual([orders[2].number]));
    expect(readable(address())).toBe('?{"c":"*walk-in"}');
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.customer }),
      words.orders.barAllCustomer,
    );

    await waitFor(() => expect(numbers()).toHaveLength(4));
    expect(address()).toBe('');
  });

  it('filter-bar: the ordered range reads the order’s own date and the planned range its planned day, each from the address', async () => {
    atWidth('wide');
    const orders = cases();
    const dated = addDays(DEMO_TODAY, -6);
    const range = (day: string, to: string) => `${day}..${to}`;
    openApp(`/orders?f=${encodeState({ o: range(dated, dated) })}`, {
      beside: <Probe />,
      override: (spied) => holdOrders(spied, orders),
    });
    await screen.findByText(orders[3].number, {}, SLOW);
    expect(numbers()).toEqual([orders[3].number]);
    await more();
    expect(screen.getAllByRole('button', { name: words.fields.presetThisWeek })).toHaveLength(3);
    await clearAll();
    await waitFor(() => expect(numbers()).toHaveLength(4));
  });

  it('filter-bar: the planned range keeps the orders planned inside it, and an order with no planned day is not kept', async () => {
    atWidth('wide');
    const orders = cases();
    openApp(
      `/orders?f=${encodeState({ e: `${addDays(DEMO_TODAY, 2)}..${addDays(DEMO_TODAY, 4)}` })}`,
      { override: (spied) => holdOrders(spied, orders) },
    );
    await screen.findByText(orders[3].number, {}, SLOW);
    expect(numbers()).toEqual([orders[3].number]);
  });

  it('filter-bar: with no order left outside the way is not drawn, and a link that names one narrows nothing', async () => {
    atWidth('wide');
    openApp(`/orders?f=${encodeState({ h: 'carrier' })}`, { beside: <Probe /> });
    await screen.findByText(DEMO_ORDERS[15].number, {}, SLOW);
    expect(numbers().length).toBeGreaterThan(4);
    await more();
    expect(screen.queryByRole('combobox', { name: words.orders.filterWay })).toBeNull();
  });

  it('filter-bar: “Ngày đặt” last week grows the weeks read to reach it', async () => {
    atWidth('wide');
    const drawn = openApp(
      `/orders?f=${encodeState({ o: `${addDays(DEMO_TODAY, -12)}..${addDays(DEMO_TODAY, -6)}` })}`,
    );
    await waitFor(() => expect(orderDaysRead(drawn.api)).toContain(addDays(DEMO_TODAY, -13)));
    expect(orderDaysRead(drawn.api)).not.toContain(addDays(DEMO_TODAY, -ORDER_LIST_DAYS * 3));
  });

  it('filter-bar: a range reaching further than the device keeps reads the weeks it keeps and no more', async () => {
    atWidth('wide');
    const drawn = openApp(
      `/orders?f=${encodeState({ o: `${addDays(DEMO_TODAY, -90)}..${addDays(DEMO_TODAY, -80)}` })}`,
    );
    await waitFor(() =>
      expect(orderDaysRead(drawn.api)).toContain(
        addDays(DEMO_TODAY, 1 - MOST_WEEKS * ORDER_LIST_DAYS),
      ),
    );
    expect(orderDaysRead(drawn.api)).not.toContain(
      addDays(DEMO_TODAY, -MOST_WEEKS * ORDER_LIST_DAYS),
    );
  });

  it('filter-bar: the link icon copies the page’s address, which holds every narrowing', async () => {
    atWidth('wide');
    const link = encodeState({ u: 1 });
    openApp(`/orders?f=${link}`, { beside: <Probe /> });
    await screen.findByText(DEMO_ORDERS[12].number, {}, SLOW);
    const copy = vi.spyOn(navigator.clipboard, 'writeText');
    await user.click(screen.getByRole('button', { name: words.staff.filterLink }));
    expect(copy).toHaveBeenCalledWith(expect.stringContaining(`f=${link}`));
    expect(await screen.findByRole('button', { name: words.staff.filterLinkCopied })).toBeTruthy();
  });
});

/** The line of a filter that leaves no order, whatever day it says it reads from. */
const NO_MATCH = new RegExp(`^${words.orders.noMatchSince.replace('{{day}}', '.+')}$`);

describe('a link that names what no order names', () => {
  beforeEach(hideByWidthNow);

  it('filter-bar: a driver and a customer no order read name keep their place in the bar, the customer by the name the customers’ copy holds', async () => {
    atWidth('wide');
    const [only] = cases();
    const orphan = DEMO_CUSTOMERS.find(
      ({ id }) => !('id' in only.customer) || only.customer.id !== id,
    )!;
    openApp(`/orders?f=${encodeState({ v: 'ghost', c: orphan.id })}`, {
      beside: <Probe />,
      override: (spied) => holdOrders(spied, [only]),
    });
    await screen.findByText(NO_MATCH, {}, SLOW);
    expect(
      (screen.getAllByRole('combobox', { name: words.orders.driver })[0] as HTMLInputElement).value,
    ).toBe('ghost');
    await more();
    await waitFor(() =>
      expect(
        screen.getByRole<HTMLInputElement>('combobox', { name: words.orders.customer }).value,
      ).toBe(orphan.name),
    );
  });

  it('filter-bar: a chosen driver no order read names is said by the name the staff’s copy holds', async () => {
    atWidth('wide');
    const [only] = cases();
    const [somebody] = DEMO_EMPLOYEES.filter(({ id }) => id !== only.request?.driver.id);
    openApp(`/orders?f=${encodeState({ v: somebody.id })}`, {
      beside: <Probe />,
      override: (spied) => holdOrders(spied, [only]),
    });
    await screen.findByText(NO_MATCH, {}, SLOW);
    await waitFor(() =>
      expect(
        (screen.getAllByRole('combobox', { name: words.orders.driver })[0] as HTMLInputElement)
          .value,
      ).toBe(somebody.name),
    );
  });

  it('filter-bar: a walk-in link with no walk-in order, and a customer no copy names, keep their choice', async () => {
    atWidth('wide');
    openApp(`/orders?f=${encodeState({ c: '*walk-in' })}`, { beside: <Probe /> });
    await screen.findByText(NO_MATCH, {}, SLOW);
    await more();
    expect(
      screen.getByRole<HTMLInputElement>('combobox', { name: words.orders.customer }).value,
    ).toBe(words.orders.walkIn);
  });

  it('filter-bar: a customer no one names, held by no copy, is said by its key', async () => {
    atWidth('wide');
    openApp(`/orders?f=${encodeState({ c: 'ghost' })}`, { beside: <Probe /> });
    await screen.findByText(NO_MATCH, {}, SLOW);
    await more();
    expect(
      screen.getByRole<HTMLInputElement>('combobox', { name: words.orders.customer }).value,
    ).toBe('ghost');
  });

  it('filter-bar: on a phone the drawer holds the way and the ranges, and a way chosen there narrows', async () => {
    atWidth('phone');
    const orders = cases();
    openApp('/orders', { beside: <Probe />, override: (spied) => holdOrders(spied, orders) });
    await screen.findByRole('link', { name: new RegExp(orders[0].number) }, SLOW);
    await user.click(screen.getByRole('button', { name: new RegExp(words.staff.filterButton) }));
    expect(screen.getByRole('heading', { name: words.orders.filterWay })).toBeTruthy();
    expect(screen.getByRole('heading', { name: words.orders.filterOrdered })).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: words.orders.outsideCarrier }));
    // the order date's “This week” chip, the first of the three ranges
    await user.click(screen.getAllByRole('radio', { name: words.fields.presetThisWeek })[0]);
    await user.click(await screen.findByRole('button', { name: /^Show 1 order/ }));
    await waitFor(() =>
      expect(readable(address())).toMatch(
        /^\?\{"h":"carrier","o":"\d{4}-\d{2}-\d{2}\.\.\d{4}-\d{2}-\d{2}"\}$/,
      ),
    );
  });
});
