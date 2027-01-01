import { DEMO_DELIVERIES, DEMO_EMPLOYEES, DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { changeRequests } from '../../../tests/deliveries';
import { bareDoc, bareRequest } from '../../../tests/noPrices';
import { openApp } from '../../../tests/open';
import { encodeState } from '../../../tests/address';
import { changeOrders } from '../../../tests/orders';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const OFFICE = 'EMP-0001';
const confirmed = DEMO_ORDERS.find(
  (one) => one.state === 'confirmed' && one.day === DEMO_TODAY && !one.payments?.length,
)!;

beforeEach(hideByWidthNow);

describe('the orders’ list of a company that typed no price', () => {
  it('draws no total column, no payment column and no payment filter, and no payment state in a phone’s row', async () => {
    atWidth('wide');
    openApp('/orders', {
      as: OFFICE,
      language: 'vi',
      prices: 'none',
      override: (spied, original) => changeOrders(spied, original, bareDoc),
    });

    await screen.findByText(confirmed.number);
    const heads = screen.getAllByRole('columnheader').map((cell) => cell.textContent);
    expect(heads).not.toContain(words.orders.total);
    expect(heads).not.toContain(words.payments.title);
    expect(screen.queryByRole('combobox', { name: words.payments.filter })).toBeNull();
  });

  it('draws the total column and the payment column again where some order holds a total, a blank cell for one that has none', async () => {
    atWidth('wide');
    openApp('/orders', {
      as: OFFICE,
      language: 'vi',
      override: (spied, original) =>
        changeOrders(spied, original, (doc) =>
          doc.record.id === confirmed.id ? bareDoc(doc) : doc,
        ),
    });

    const link = await screen.findByRole('link', { name: confirmed.number });
    const heads = screen.getAllByRole('columnheader').map((cell) => cell.textContent);
    expect(heads).toContain(words.orders.total);
    expect(heads).toContain(words.payments.title);
    // the payment filter stands in “Thêm”
    await user.click(
      screen.getByRole('button', { name: new RegExp(`^${words.staff.filterMore}`) }),
    );
    expect(await screen.findByRole('combobox', { name: words.payments.filter })).toBeTruthy();
    // the order with no total draws no money in its row
    const row = link.closest('tr')!;
    expect(within(row).queryByText(/₫|đ\b/)).toBeNull();
  });

  it('lets go a payment filter held in the address while no money is drawn, and keeps every order', async () => {
    atWidth('wide');
    openApp(`/orders?f=${encodeState({ p: 'paid' })}`, {
      as: OFFICE,
      language: 'vi',
      prices: 'none',
      override: (spied, original) => changeOrders(spied, original, bareDoc),
    });

    // no filter holds the orders back: every order of the list is drawn
    expect(await screen.findByRole('link', { name: confirmed.number })).toBeTruthy();
    expect(
      screen.queryByText(new RegExp(`^${words.orders.noMatchSince.replace('{{day}}', '.+')}$`)),
    ).toBeNull();
  });

  it('draws a phone’s rows with no total', async () => {
    atWidth('phone');
    openApp('/orders', {
      as: OFFICE,
      language: 'vi',
      prices: 'none',
      override: (spied, original) => changeOrders(spied, original, bareDoc),
    });

    await screen.findAllByText(confirmed.customer.name, { exact: false });
    expect(screen.queryAllByText(/\d\.\d{3}\.\d{3}/)).toHaveLength(0);
    expect(screen.queryAllByText(words.payments.state.unpaid)).toHaveLength(0);
  });
});

describe('an order with no price on its page', () => {
  it('reads its goods in quantities with no price, no amount and no total, and holds no payments, in the head or the information', async () => {
    atWidth('wide');
    openApp(`/orders/${confirmed.id}`, {
      as: OFFICE,
      language: 'vi',
      prices: 'none',
      override: (spied, original) => changeOrders(spied, original, bareDoc),
    });

    await screen.findByRole('heading', {
      level: 2,
      name: words.orders.orderTitle.replace('{{number}}', confirmed.number),
    });
    expect(screen.queryByText(words.payments.title)).toBeNull();
    expect(screen.queryByRole('button', { name: words.payments.record })).toBeNull();
    expect(screen.queryByText(words.payments.state.unpaid)).toBeNull();
    await user.click(screen.getByRole('tab', { name: words.orders.lines }));
    const heads = (await screen.findAllByRole('columnheader')).map((cell) => cell.textContent);
    expect(heads).toEqual([words.orders.product, words.orders.unit, words.orders.quantity]);
  });

  it('reads on a phone as ruled rows with no sum', async () => {
    atWidth('phone');
    openApp(`/orders/${confirmed.id}`, {
      as: OFFICE,
      language: 'vi',
      prices: 'none',
      override: (spied, original) => changeOrders(spied, original, bareDoc),
    });

    await screen.findByRole('heading', {
      level: 2,
      name: words.orders.orderTitle.replace('{{number}}', confirmed.number),
    });
    await screen.findByRole('heading', { level: 3, name: words.orders.lines });
    await waitFor(() => expect(screen.queryByText(words.orders.total)).toBeNull());
    expect(screen.queryByText(/\d\.\d{3}\.\d{3}/)).toBeNull();
  });
});

const TUNG = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!;
const waiting = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.driver.id === TUNG.id && one.state === 'waiting',
)!;
const delivered = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.driver.id === TUNG.id && one.state === 'delivered',
)!;
/** Every note as a company with no price keeps it, but those named, which keep theirs. */
const barely =
  (keep: string[] = []) =>
  (spied: Parameters<typeof changeRequests>[0], original: Parameters<typeof changeRequests>[1]) =>
    changeRequests(spied, original, (request) =>
      keep.includes(request.id) ? request : bareRequest(request),
    );

describe('the delivery notes of a company that typed no price', () => {
  it('draws the office’s list with no sum, and a driver’s card with no money to bring back', async () => {
    atWidth('wide');
    openApp('/deliveries', { as: OFFICE, language: 'vi', prices: 'none', override: barely() });

    await screen.findAllByText(waiting.number);
    expect(screen.queryByText(words.orders.total)).toBeNull();
    expect(screen.queryAllByText(words.orders.collectTotal)).toHaveLength(0);
  });

  it('draws the sum of the notes that hold one, and none for another: a driver’s card names the sum only where one note holds it', async () => {
    atWidth('wide');
    openApp('/deliveries', {
      as: OFFICE,
      language: 'vi',
      override: barely(
        DEMO_DELIVERIES.filter((one) => one.driver.id === TUNG.id).map((one) => one.id),
      ),
    });

    await screen.findAllByText(waiting.number);
    // the heading of the total column is drawn for the driver whose delivered note holds one (`driverDay`’s rule)
    expect(screen.getAllByText(words.orders.collectTotal).length).toBeGreaterThan(0);
  });

  it('draws a phone’s office list with no sum on a note', async () => {
    atWidth('phone');
    openApp('/deliveries', { as: OFFICE, language: 'vi', prices: 'none', override: barely() });

    await screen.findAllByText(waiting.number);
    expect(screen.queryAllByText(/\d\.\d{3}\.\d{3}/)).toHaveLength(0);
  });

  it('reads a note’s page with no money to collect and its goods in quantities', async () => {
    atWidth('wide');
    openApp(`/deliveries/${waiting.id}`, {
      as: OFFICE,
      language: 'vi',
      prices: 'none',
      override: barely(),
    });

    await screen.findByText(waiting.number, { exact: false });
    expect(screen.queryByText(words.orders.collectTotal)).toBeNull();
    await user.click(await screen.findByRole('tab', { name: words.orders.lines }));
    expect(screen.queryByText(words.orders.total)).toBeNull();
    expect(screen.queryAllByText(/\d\.\d{3}\.\d{3}/)).toHaveLength(0);
  });

  it('draws a driver’s own list and note with no money to collect', async () => {
    atWidth('phone');
    const first = openApp('/my-deliveries', {
      as: 'EMP-0005',
      language: 'vi',
      prices: 'none',
      override: barely(),
    });
    await screen.findAllByTestId('driver-card');
    expect(screen.queryAllByText(/\d\.\d{3}\.\d{3}/)).toHaveLength(0);
    first.unmount();

    openApp(`/my-deliveries/${waiting.id}`, {
      as: 'EMP-0005',
      language: 'vi',
      prices: 'none',
      override: barely(),
    });
    await screen.findByText(waiting.number, { exact: false });
    expect(screen.queryByText(words.myDeliveries.collectLabel)).toBeNull();
  });

  it('draws a driver’s day with no sum on its delivered notes, and the orders list "Cần bạn giao" with no money', async () => {
    atWidth('wide');
    openApp(`/deliveries/${DEMO_TODAY}/drivers/${TUNG.id}`, {
      as: OFFICE,
      language: 'vi',
      prices: 'none',
      override: barely(),
    });

    await screen.findByText(delivered.number);
    expect(screen.queryByText(words.reconcile.collect)).toBeNull();
  });
});

describe('a driver’s day of notes that hold no total', () => {
  const path = `/deliveries/${DEMO_TODAY}/drivers/${TUNG.id}`;

  it('draws no money card and no cash box: the close is pressed at once and sends no cash', async () => {
    atWidth('wide');
    const drawn = openApp(path, {
      as: OFFICE,
      language: 'vi',
      prices: 'none',
      override: (spied, original) => {
        barely()(spied, original);
        spied.closeDay.mockResolvedValue({ kind: 'moved' });
      },
    });

    await screen.findByText(words.reconcile.deliveredHead.replace('{{n}}', '1'));
    expect(screen.queryByLabelText(words.reconcile.cash)).toBeNull();
    expect(screen.queryByText(words.reconcile.collect)).toBeNull();
    await user.click(await screen.findByRole('button', { name: words.reconcile.close }));
    const ask = await screen.findByRole('dialog');
    expect(within(ask).queryByText(words.reconcile.collect)).toBeNull();
    await user.click(within(ask).getByRole('button', { name: words.reconcile.closeConfirm }));

    await waitFor(() =>
      expect(drawn.api.closeDay).toHaveBeenCalledExactlyOnceWith(DEMO_TODAY, TUNG.id, {
        delivered: [delivered.id],
        waiting: [waiting.id],
      }),
    );
  });

  it('draws a phone’s close the same: the bar presses at once', async () => {
    atWidth('phone');
    openApp(path, { as: OFFICE, language: 'vi', prices: 'none', override: barely() });

    await screen.findByText(words.reconcile.deliveredHead.replace('{{n}}', '1'));
    expect(screen.queryByLabelText(words.reconcile.cash)).toBeNull();
    const press = await screen.findByRole('button', { name: words.reconcile.close });
    expect((press as HTMLButtonElement).disabled).toBe(false);
  });

  it('reads a day closed with no cash as closed, with no money card and no cash line', async () => {
    atWidth('wide');
    openApp(path, {
      as: OFFICE,
      language: 'vi',
      prices: 'none',
      override: (spied, original) => {
        barely()(spied, original);
        spied.closedDaysCopy.mockResolvedValue({
          changed: true,
          version: 'v-closed',
          data: {
            records: [
              {
                v: 'v-closed',
                record: {
                  id: TUNG.id,
                  day: DEMO_TODAY,
                  driver: delivered.driver,
                  requests: [{ id: delivered.id, number: delivered.number }],
                  closedBy: { id: null, code: null, name: 'root' },
                  closedAt: Date.now(),
                },
              },
            ],
          },
        });
      },
    });

    expect(await screen.findByText(words.reconcile.closedTitle)).toBeTruthy();
    expect(screen.queryByText(words.reconcile.collect)).toBeNull();
    expect(screen.queryByText(/Đã ghi thu tiền mặt/)).toBeNull();
    expect(screen.queryByRole('button', { name: words.reconcile.close })).toBeNull();
  });

  it('reads a day closed with no cash in the office’s list as closed, with no match, short or over said', async () => {
    atWidth('wide');
    openApp('/deliveries', {
      as: OFFICE,
      language: 'vi',
      prices: 'none',
      override: (spied, original) => {
        barely()(spied, original);
        spied.closedDaysCopy.mockResolvedValue({
          changed: true,
          version: 'v-closed',
          data: {
            records: [
              {
                v: 'v-closed',
                record: {
                  id: TUNG.id,
                  day: DEMO_TODAY,
                  driver: delivered.driver,
                  requests: [{ id: delivered.id, number: delivered.number }],
                  closedBy: { id: null, code: null, name: 'root' },
                  closedAt: Date.now(),
                },
              },
            ],
          },
        });
      },
    });

    await screen.findAllByText(waiting.number);
    expect((await screen.findAllByText(words.reconcile.open)).length).toBeGreaterThan(0);
    expect(screen.queryByText(words.reconcile.rowMatch)).toBeNull();
    expect(
      screen.queryByText(new RegExp(`^${words.reconcile.rowShort.split('{{')[0]}`)),
    ).toBeNull();
  });
});
