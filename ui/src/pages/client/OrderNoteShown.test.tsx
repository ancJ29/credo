import { confirmThenSend } from '../../../tests/give';
import { newFiledId } from '@credo/shared';
import {
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
} from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { changeRequests } from '../../../tests/deliveries';
import { firstMade } from '../../../tests/made';
import { driversIn } from '../../../tests/staff';
import { newId } from '../../ids';
import { openApp } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const NOTE = 'Gọi trước khi giao';
const MEMO = 'Đi lối cổng sau';
const LAN = 'EMP-0001';
const TUNG = 'EMP-0005';
const waiting = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === TUNG,
)!;
const sent = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.request !== null)!;
const noted = (
  spied: Parameters<typeof changeRequests>[0],
  original: Parameters<typeof changeRequests>[1],
) => {
  changeRequests(spied, original, (one) => ({ ...one, note: NOTE, driverNote: MEMO }));
  changeOrders(spied, original, (doc) => ({ ...doc, record: { ...doc.record, note: NOTE } }));
};

beforeEach(hideByWidthNow);

describe('the note of an order is read where the order and its delivery are', () => {
  it('on the driver’s page, phone and wide, and not in the list’s rows', async () => {
    for (const width of ['phone', 'wide'] as const) {
      atWidth(width);
      const { unmount } = openApp('/my-deliveries', { as: TUNG, language: 'vi', override: noted });
      await screen.findAllByTestId('driver-card');
      expect(screen.queryByText(NOTE, { exact: false })).toBeNull();
      unmount();
      const page = openApp(`/my-deliveries/${waiting.id}`, {
        as: TUNG,
        language: 'vi',
        override: noted,
      });
      // the memo for the driver stands before the goods, the order's note after them, each under its own name
      const goods = await screen.findByRole('heading', { name: words.myDeliveries.goods });
      const before = Node.DOCUMENT_POSITION_PRECEDING;
      const after = Node.DOCUMENT_POSITION_FOLLOWING;
      expect(
        goods.compareDocumentPosition(screen.getByText(words.orders.driverNote)) & before,
      ).toBe(before);
      expect(goods.compareDocumentPosition(screen.getByText(MEMO)) & before).toBe(before);
      expect(goods.compareDocumentPosition(screen.getByText(words.orders.note)) & after).toBe(
        after,
      );
      expect(goods.compareDocumentPosition(screen.getByText(NOTE)) & after).toBe(after);
      expect(screen.queryByRole('button', { name: words.orders.editDriverNote })).toBeNull();
      page.unmount();
    }
  });

  it('on the office’s delivery page and its quick view, and on the order’s page and its quick view', async () => {
    atWidth('wide');
    const request = openApp(`/deliveries/${waiting.id}`, {
      as: LAN,
      language: 'vi',
      override: noted,
    });
    // the delivery's own page holds both in its information tab: the memo, then the order's note under its own name
    const memo = await screen.findByText(MEMO);
    expect(screen.getByText(words.orders.driverNote)).toBeTruthy();
    expect(screen.getByText(words.orders.note)).toBeTruthy();
    expect(
      memo.compareDocumentPosition(screen.getByText(NOTE)) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByRole('button', { name: words.orders.editDriverNote })).toBeTruthy();
    request.unmount();

    // the order's page holds it as a section of its information, wide and on a phone
    const order = openApp(`/orders/${sent.id}`, { as: LAN, language: 'vi', override: noted });
    expect(await screen.findByText(words.orders.note)).toBeTruthy();
    expect(await screen.findByText(NOTE)).toBeTruthy();
    order.unmount();

    atWidth('phone');
    openApp(`/orders/${sent.id}`, { as: LAN, language: 'vi', override: noted });
    expect(await screen.findByText(words.orders.note)).toBeTruthy();
    // a closed fold says the note as its line (and holds it inside, drawn a moment later)
    expect((await screen.findAllByText(NOTE)).length).toBeGreaterThan(0);
  });

  it('as a field of each quick view', async () => {
    atWidth('wide');
    const deliveries = openApp('/deliveries', { as: LAN, language: 'vi', override: noted });
    await user.click(await screen.findByRole('link', { name: waiting.number }));
    const sheet = within(await screen.findByRole('dialog'));
    expect(sheet.getByText(NOTE)).toBeTruthy();
    expect(sheet.getByText(words.orders.driverNote)).toBeTruthy();
    expect(sheet.getByText(MEMO)).toBeTruthy();
    deliveries.unmount();

    openApp('/orders', { as: LAN, language: 'vi', override: noted });
    await user.click(await screen.findByRole('link', { name: sent.number }));
    expect(within(await screen.findByRole('dialog')).getByText(NOTE)).toBeTruthy();
  });
});

describe('the note an order holds is copied to its delivery at the give', () => {
  it('copies it to the delivery the fake makes, and none where the order had none', async () => {
    const { api } = openApp('/orders', { as: LAN, language: 'vi' });
    const [driver] = await driversIn(api);
    const give = async (note?: string) => {
      const made = await firstMade(
        api.createOrder({
          id: newFiledId('orders', DEMO_TODAY, newId()),
          customerId: DEMO_CUSTOMERS[0].id,
          lines: [{ productId: DEMO_PRODUCTS[0].id, quantity: 1 }],
          extra: {},
          ...(note === undefined ? {} : { note }),
        }),
      );
      const sentOut = await confirmThenSend(api, made.record.id, {
        id: newFiledId('deliveries', DEMO_TODAY, newId()),
        version: made.v,
        driverId: driver.id,
        day: DEMO_TODAY,
      });
      return sentOut.kind === 'done' ? sentOut.doc.request?.record.note : 'refused';
    };

    expect(await give(NOTE)).toBe(NOTE);
    expect(await give()).toBeUndefined();
  });
});
