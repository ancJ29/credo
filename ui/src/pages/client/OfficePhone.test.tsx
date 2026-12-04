import {
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
} from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp, person } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const TUNG = person('EMP-0005');
const money = (amount: number) =>
  words.orders.money.replace('{{amount}}', new Intl.NumberFormat('en').format(amount));
const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 2, name });
const today = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY);
const request = today.find((one) => one.driver.id === TUNG.id && one.state === 'delivered')!;
const waiting = today.find((one) => one.driver.id === TUNG.id && one.state !== 'delivered')!;
const rowOf = (name: string) => screen.findByRole('button', { name });

describe('the office’s tables on a phone', () => {
  it('the driver’s requests are rows, a group a driver, a row its number and customer with its total, address and state, a press opening the request', async () => {
    atWidth('phone');
    openApp('/deliveries', { as: LAN });

    const groups = await screen.findAllByRole('heading', { level: 3 });
    expect(groups.map((one) => one.textContent)).toEqual([
      `Võ Thanh Tùng ${words.orders.requestCount.replace('{{n}}', '3')}`,
      `Đặng Hoài Nam ${words.orders.requestCount.replace('{{n}}', '2')}`,
    ]);
    expect(screen.queryByRole('table')).toBeNull();
    const row = await rowOf(`${request.number} · ${request.customer.name}`);
    expect(row.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getAllByText(new RegExp(`^${money(request.total)}`)).length).toBeGreaterThan(0);
    const waitingRow = await rowOf(`${waiting.number} · ${waiting.customer.name}`);
    const line = document.getElementById(waitingRow.getAttribute('aria-describedby')!)!;
    expect(line.textContent).toBe(waiting.order.number);
    expect(line.textContent).not.toContain(money(waiting.total));
    await user.click(row);
    expect(
      await heading(words.orders.requestTitle.replace('{{number}}', request.number)),
    ).toBeTruthy();
  });

  it('a request with no address says its total alone', async () => {
    atWidth('phone');
    openApp('/deliveries', {
      as: LAN,
      override: (spied, original) => {
        spied.listDeliveries.mockImplementation(async (day) =>
          (await original.listDeliveries(day)).map((one) => ({
            ...one,
            customer: { ...one.customer, extra: {} },
          })),
        );
      },
    });

    await rowOf(`${request.number} · ${request.customer.name}`);
    expect(screen.getAllByText(money(request.total)).length).toBeGreaterThan(0);
  });

  it('the orders are rows, an order’s number and customer, its total and day, its state, a press opening the order', async () => {
    atWidth('phone');
    openApp('/orders', { as: LAN });

    const order = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
    const row = await rowOf(`${order.number} · ${order.customer.name}`);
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
    expect(await screen.findByRole('link', { name: words.lists.customers.back })).toBeTruthy();
    first.unmount();

    openApp('/products');
    const product = DEMO_PRODUCTS[0];
    await rowOf(product.name);
    expect(
      screen.getAllByText(new RegExp(`^${product.code} · ${product.unit}`)).length,
    ).toBeGreaterThan(0);
  });

  it('a driver’s day draws its requests as rows, the sum to collect under the delivered ones, a press opening the request; the waiting ones have no total', async () => {
    atWidth('phone');
    openApp(`/deliveries/${DEMO_TODAY}/drivers/${TUNG.id}`, { as: LAN });

    const row = await rowOf(`${request.number} · ${request.customer.name}`);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText(`${words.reconcile.toCollect} ${money(request.total)}`)).toBeTruthy();
    const waitingRow = await rowOf(`${waiting.number} · ${waiting.customer.name}`);
    const line = document.getElementById(waitingRow.getAttribute('aria-describedby')!)!;
    expect(line.textContent).toBe(waiting.order.number);
    expect(line.textContent).not.toContain(money(waiting.total));
    await user.click(row);
    expect(
      await heading(words.orders.requestTitle.replace('{{number}}', request.number)),
    ).toBeTruthy();
  });
});
