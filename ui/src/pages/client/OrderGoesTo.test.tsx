import { type DeliveryRequest, isWalkIn, type Order } from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { changeRequests } from '../../../tests/deliveries';
import { openApp, type Spied } from '../../../tests/open';
import { holdOrders } from '../../../tests/orders';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const ELSEWHERE = 'Nhà xe Kim Long, Bến xe An Sương';

const sent = DEMO_ORDERS.find(
  (one) => one.day === DEMO_TODAY && one.state === 'confirmed' && one.request !== null,
)!;
const own = String(sent.customer.extra['address']);

/** The order's live delivery goes elsewhere, and stands in this state. */
const elsewhere = (state: DeliveryRequest['state']) => (spied: Spied, original: Api) =>
  changeRequests(spied, original, (one) =>
    one.id === sent.request!.id
      ? {
          ...one,
          state,
          ...(state === 'delivered' ? { deliveredAt: Date.parse(`${one.day}T03:00:00Z`) } : {}),
          customer: { ...one.customer, extra: { ...one.customer.extra, address: ELSEWHERE } },
        }
      : one,
  );
const reader = (spied: Spied) =>
  spied.me.mockResolvedValue({
    user: { name: 'Xem', root: false, permissions: { 'orders.canView': true } },
  });

const openOrder = (override: (spied: Spied, original: Api) => void, id = sent.id) =>
  openApp(`/orders/${id}`, { as: LAN, language: 'vi', override });

beforeEach(hideByWidthNow);

describe('the address an order says while its goods are on a delivery', () => {
  it('is the delivery’s, on a phone, waiting or delivered', async () => {
    expect(isWalkIn(sent.customer)).toBe(false);
    expect(own).not.toBe(ELSEWHERE);
    atWidth('phone');
    for (const state of ['waiting', 'delivered'] as const) {
      const page = openOrder(elsewhere(state));
      expect(await screen.findByText(ELSEWHERE, { exact: false })).toBeTruthy();
      expect(screen.queryByText(own, { exact: false })).toBeNull();
      page.unmount();
    }
  });

  it('is the order’s own where the delivery is cancelled, or there is none', async () => {
    const cancelled = openOrder(elsewhere('cancelled'));
    expect(await screen.findByText(own, { exact: false })).toBeTruthy();
    await waitFor(() => expect(cancelled.api.deliveriesCopy).toHaveBeenCalled());
    expect(screen.queryByText(ELSEWHERE, { exact: false })).toBeNull();
    cancelled.unmount();

    const unsent: Order = { ...sent, request: null };
    const page = openOrder((spied, original) => {
      elsewhere('waiting')(spied, original);
      holdOrders(spied, [unsent]);
    });
    expect(await screen.findByText(own, { exact: false })).toBeTruthy();
    expect(page.api.deliveriesCopy).not.toHaveBeenCalled();
  });

  it('is the order’s own for one who may not see deliveries, who is asked for none', async () => {
    const confirmed = openOrder((spied, original) => {
      elsewhere('waiting')(spied, original);
      reader(spied);
    });
    expect(await screen.findByText(own, { exact: false })).toBeTruthy();
    // the orders' own read of a confirmed order's delivery day is for every reader; its address is not drawn
    await waitFor(() => expect(confirmed.api.deliveriesCopy).toHaveBeenCalled());
    expect(screen.queryByText(ELSEWHERE, { exact: false })).toBeNull();
    confirmed.unmount();

    // a delivered order has no such read, so none is made at all
    const delivered = openOrder((spied, original) => {
      elsewhere('delivered')(spied, original);
      holdOrders(spied, [{ ...sent, state: 'fulfilled' }]);
      reader(spied);
    });
    expect(await screen.findByText(own, { exact: false })).toBeTruthy();
    expect(screen.queryByText(ELSEWHERE, { exact: false })).toBeNull();
    expect(delivered.api.deliveriesCopy).not.toHaveBeenCalled();
  });

  it('is said the same in the order’s quick view, by the same right', async () => {
    atWidth('wide');
    for (const may of [true, false]) {
      const page = openApp('/orders', {
        as: LAN,
        language: 'vi',
        override: (spied, original) => {
          elsewhere('waiting')(spied, original);
          holdOrders(spied, [sent]);
          if (!may) reader(spied);
        },
      });
      await user.click(await screen.findByRole('link', { name: sent.number }));
      const sheet = within(
        await screen.findByRole('dialog', {
          name: words.orders.orderTitle.replace('{{number}}', sent.number),
        }),
      );
      expect(await sheet.findByText(may ? ELSEWHERE : own)).toBeTruthy();
      expect(sheet.queryByText(may ? own : ELSEWHERE)).toBeNull();
      page.unmount();
    }
  });
});
