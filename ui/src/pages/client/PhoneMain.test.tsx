import { type OrderDoc } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { atWidth } from '../../../tests/width';
import { type Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const OFFICE = 'EMP-0001';
const { order } = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === 'EMP-0005',
)!;
const filled = () =>
  [...document.querySelectorAll('[data-meaning="main"]')].map((one) => one.textContent);

/** The order with no delivery: confirmed and not given yet, or (`back`) its goods on the way back. */
const given = (back: boolean) => (spied: Spied, original: Api) =>
  changeOrders(spied, original, (doc: OrderDoc) =>
    doc.record.id === order.id
      ? {
          ...doc,
          record: {
            ...doc.record,
            request: null,
            ...(back
              ? { goods: 'out' as const, returning: true as const }
              : { dropped: undefined, confirmedOn: DEMO_TODAY }),
          },
        }
      : doc,
  );

afterEach(() => atWidth('wide'));

describe('a phone draws the order page’s one main act as its one filled button', () => {
  it.each([
    ['a confirmed order not yet given to a driver', false, words.orders.confirm],
    ['an order whose goods are coming back', true, words.orders.sendAgain],
  ] as const)('%s', async (_name, back, send) => {
    atWidth('phone');
    openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi', override: given(back) });
    await screen.findByRole('heading', {
      level: 2,
      name: words.orders.orderTitle.replace('{{number}}', order.number),
    });
    await screen.findByRole('button', { name: send });
    expect(filled().length).toBe(1);
    expect(screen.getByRole('button', { name: send }).getAttribute('data-meaning')).toBe('main');
    expect(
      screen.getByRole('group', { name: words.orders.acts }).querySelector('[data-meaning]'),
    ).toBeNull();
  });
});
