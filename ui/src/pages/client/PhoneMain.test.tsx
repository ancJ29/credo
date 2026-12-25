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

/** The phone's "Sửa đơn" is in the ⋯ menu. */
const openCorrect = async () => {
  await user.click(await screen.findByRole('button', { name: words.person.moreActs }));
  await user.click(await screen.findByRole('button', { name: words.orders.correct }));
};

describe('a phone draws the order page’s one main act as its one filled button', () => {
  it.each([
    ['a confirmed order not yet given to a driver', false, words.orders.confirm, 'main'],
    // the goods are received back first: the give is offered plain beside that
    ['an order whose goods are coming back', true, words.orders.sendAgain, 'plain'],
  ] as const)('%s', async (_name, back, send, meaning) => {
    atWidth('phone');
    openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      plain: true,
      override: given(back),
    });
    await screen.findByRole('heading', {
      level: 2,
      name: words.orders.orderTitle.replace('{{number}}', order.number),
    });
    await screen.findByRole('button', { name: send });
    expect(filled().length).toBe(1);
    expect(screen.getByRole('button', { name: send }).getAttribute('data-meaning')).toBe(meaning);
    // the filled act is in the status row, not apart from it
    expect(
      within(screen.getByRole('group', { name: words.orders.statusMoves })).getByRole('button', {
        name: send,
      }),
    ).toBeTruthy();
  });

  it.each([
    ['filled', false],
    ['plain while "Sửa lại đơn" is open', true],
  ] as const)('the send, %s, is pressed and the dialog asks', async (_name, correcting) => {
    atWidth('phone');
    openApp(`/orders/${unsent.id}`, { as: OFFICE, language: 'vi', plain: true });
    await screen.findByRole('heading', {
      level: 2,
      name: words.orders.orderTitle.replace('{{number}}', unsent.number),
    });
    if (correcting) {
      await openCorrect();
      await screen.findByRole('button', { name: words.orders.correctSave });
    }
    const send = await screen.findByRole('button', { name: words.orders.sendAgain });
    expect(send.getAttribute('data-meaning')).toBe(correcting ? 'plain' : 'main');
    await user.click(send);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: words.orders.sendAgainSubmit })).toBeTruthy();
  });

  it('the send of an order never given, while "Sửa lại đơn" is open, is plain and its press asks', async () => {
    atWidth('phone');
    openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      plain: true,
      override: given(false),
    });
    await screen.findByRole('heading', {
      level: 2,
      name: words.orders.orderTitle.replace('{{number}}', order.number),
    });
    await openCorrect();
    await screen.findByRole('button', { name: words.orders.correctSave });
    const send = await screen.findByRole('button', { name: words.orders.confirm });
    expect(send.getAttribute('data-meaning')).toBe('plain');
    await user.click(send);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: words.orders.confirmSubmit })).toBeTruthy();
  });
});
