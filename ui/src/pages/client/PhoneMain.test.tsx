import { type OrderDoc } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { atWidth } from '../../../tests/width';
import { unhurried } from '../../../tests/taps';
import { type Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

// a test presses faster than a hand: a foot's or a bar's second tap is held off
beforeEach(unhurried);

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
    [
      'a give again',
      words.orders.sendAgain,
      words.orders.sendAgainSubmit,
      unsent.id,
      unsent.number,
    ],
    ['a first give', words.orders.confirm, words.orders.confirmSubmit, order.id, order.number],
  ] as const)(
    '%s is not drawn while the order is corrected, the save the one filled button; with the correction left it is filled and its press asks',
    async (_name, send, submit, id, number) => {
      atWidth('phone');
      openApp(`/orders/${id}`, {
        as: OFFICE,
        language: 'vi',
        plain: true,
        override: id === order.id ? given(false) : undefined,
      });
      await screen.findByRole('heading', {
        level: 2,
        name: words.orders.orderTitle.replace('{{number}}', number),
      });
      await openCorrect();
      await screen.findByRole('button', { name: words.orders.correctSave });
      expect(screen.queryByRole('button', { name: send })).toBeNull();
      expect(filled()).toEqual([words.orders.correctSave]);

      await user.click(screen.getByRole('button', { name: words.person.stopEdit }));
      const press = await screen.findByRole('button', { name: send });
      expect(press.getAttribute('data-meaning')).toBe('main');
      await user.click(press);
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByRole('button', { name: submit })).toBeTruthy();
    },
  );
});
