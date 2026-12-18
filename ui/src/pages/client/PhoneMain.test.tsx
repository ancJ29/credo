import { type OrderDoc } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { atWidth } from '../../../tests/width';
import { type Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const OFFICE = 'EMP-0001';
const { order } = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === 'EMP-0005',
)!;
const unsent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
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

  it.each([
    ['filled', false],
    ['plain while "Sửa lại đơn" is open', true],
  ] as const)('the send, %s, is pressed and the dialog asks', async (_name, correcting) => {
    atWidth('phone');
    openApp(`/orders/${unsent.id}`, { as: OFFICE, language: 'vi' });
    await screen.findByRole('heading', {
      level: 2,
      name: words.orders.orderTitle.replace('{{number}}', unsent.number),
    });
    if (correcting) {
      await user.click(await screen.findByRole('button', { name: words.orders.correct }));
      await screen.findByRole('button', { name: words.orders.correctSave });
    }
    const send = await screen.findByRole('button', { name: words.orders.sendAgain });
    expect(send.getAttribute('data-meaning')).toBe(correcting ? null : 'main');
    await user.click(send);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: words.orders.sendAgainSubmit })).toBeTruthy();
  });

  it('the send of an order never given, while "Sửa lại đơn" is open, is plain and its press asks', async () => {
    atWidth('phone');
    openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi', override: given(false) });
    await screen.findByRole('heading', {
      level: 2,
      name: words.orders.orderTitle.replace('{{number}}', order.number),
    });
    await user.click(await screen.findByRole('button', { name: words.orders.correct }));
    await screen.findByRole('button', { name: words.orders.correctSave });
    const send = await screen.findByRole('button', { name: words.orders.confirm });
    expect(send.getAttribute('data-meaning')).toBeNull();
    await user.click(send);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: words.orders.confirmSubmit })).toBeTruthy();
  });
});
