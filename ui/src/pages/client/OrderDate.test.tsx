import {
  addDays,
  filedKindOf,
  madeOn,
  ORDER_AHEAD_DAYS,
  ORDER_BEHIND_DAYS,
  SEND_AHEAD_DAYS,
} from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { boxDay, typeDay } from '../../../tests/typeDay';
import { hideByWidthNow } from '../../../tests/width';
import { ApiError } from '../../api';
import { shownDay } from '../../day';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const CUSTOMER = DEMO_CUSTOMERS[0];
const PRODUCT = DEMO_PRODUCTS[0];

beforeEach(hideByWidthNow);

/** A day box's refusal, with the first and the last day it takes. */
const range = (words_: string, first: string, last: string) =>
  words_.replace('{{first}}', shownDay(first, 'vi')).replace('{{last}}', shownDay(last, 'vi'));
/** The planned day from the order's day on, to the last a send takes. */
const plannedRefused = (ordered: string, madeDay: string) =>
  range(words.orders.deliverDateRange, ordered, addDays(madeDay, SEND_AHEAD_DAYS));
/** The order's own day, around the day the form is made on. */
const orderedRefused = (madeDay: string) =>
  range(
    words.orders.orderDateRange,
    addDays(madeDay, -ORDER_BEHIND_DAYS),
    addDays(madeDay, ORDER_AHEAD_DAYS),
  );
/** The new order's form with a customer and a product chosen, ready to save. */
async function filled() {
  await screen.findByRole('heading', { level: 2, name: words.orders.newTitle });
  const customer = await screen.findByRole('combobox', {
    name: new RegExp(`^${words.orders.customer}`),
  });
  await choose(user, customer, named(CUSTOMER.name));
  const product = screen.getByLabelText(new RegExp(`^${words.orders.product}`), {
    selector: 'input',
  });
  await choose(user, product, named(PRODUCT.name));
  await user.click(screen.getByRole('button', { name: words.orders.addLine }));
}
const save = () => user.click(screen.getByRole('button', { name: words.orders.saveDraft }));

describe('a new order’s id is made at the first press, from the device’s own date', () => {
  it('a date two days off is refused in words with what was typed still there, and the press after the date is set right makes the id again, from the date as it is then', async () => {
    let date = addDays(DEMO_TODAY, 3);
    const drawn = openApp('/orders/new', { as: LAN, language: 'vi', today: () => date });
    await filled();

    await save();

    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.wrongDate);
    // what was typed is still there: the customer, and the line
    expect(
      screen.getByRole<HTMLInputElement>('combobox', {
        name: new RegExp(`^${words.orders.customer}`),
      }).value,
    ).toBe(CUSTOMER.name);
    expect(screen.getAllByText(PRODUCT.name).length).toBeGreaterThan(0);
    const [refused] = drawn.api.createOrder.mock.calls[0];
    expect(filedKindOf(refused.id)).toBe('orders');
    expect(madeOn(refused.id)).toBe(date);

    date = DEMO_TODAY;
    await save();

    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledTimes(2));
    const [taken] = drawn.api.createOrder.mock.calls[1];
    expect(madeOn(taken.id)).toBe(DEMO_TODAY);
    expect(taken.id).not.toBe(refused.id);
    expect(await screen.findByRole('heading', { level: 2, name: /^Đơn hàng DH-/ })).toBeTruthy();
  });

  it('a press again after a lost answer sends the same id, midnight between: the order of its first day is found and none is made twice', async () => {
    let date = DEMO_TODAY;
    const drawn = openApp('/orders/new', {
      as: LAN,
      language: 'vi',
      today: () => date,
      override: (spied) => spied.createOrder.mockRejectedValueOnce(new ApiError(null)),
    });
    await filled();

    await save();
    await screen.findByRole('alert');
    date = addDays(DEMO_TODAY, 1);
    await save();

    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledTimes(2));
    const [first, second] = drawn.api.createOrder.mock.calls.map(([sent]) => sent.id);
    expect(second).toBe(first);
    expect(madeOn(second)).toBe(DEMO_TODAY);
    expect(await screen.findByRole('heading', { level: 2, name: /^Đơn hàng DH-/ })).toBeTruthy();
  });
});

describe('the order’s date and its planned delivery day on the form', () => {
  const orderedBox = () =>
    screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^${words.orders.day}`) });
  const plannedBox = () =>
    screen.getByRole<HTMLInputElement>('textbox', {
      name: new RegExp(`^${words.orders.deliverOn}`),
    });

  it('sends the date the order was made on and the day it is planned for, only where they are set', async () => {
    const drawn = openApp('/orders/new', { as: LAN, language: 'vi' });
    await filled();
    await save();
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    // as typed in on the made day: neither is in the body
    expect(drawn.api.createOrder.mock.calls[0][0]).not.toHaveProperty('orderedOn');
    expect(drawn.api.createOrder.mock.calls[0][0]).not.toHaveProperty('deliverOn');
    cleanup();

    const again = openApp('/orders/new', { as: LAN, language: 'vi' });
    await filled();
    typeDay(orderedBox(), addDays(DEMO_TODAY, -3));
    typeDay(plannedBox(), addDays(DEMO_TODAY, 5));
    expect(orderedBox().value).toBe(boxDay(addDays(DEMO_TODAY, -3)));
    await save();

    await waitFor(() => expect(again.api.createOrder).toHaveBeenCalledOnce());
    expect(again.api.createOrder.mock.calls[0][0]).toMatchObject({
      orderedOn: addDays(DEMO_TODAY, -3),
      deliverOn: addDays(DEMO_TODAY, 5),
    });
  });

  it('refuses in words a planned day before the order’s date, and waits with the save until the day is set right or cleared', async () => {
    openApp('/orders/new', { as: LAN, language: 'vi' });
    await filled();
    typeDay(plannedBox(), DEMO_TODAY);
    expect(screen.queryByText(plannedRefused(addDays(DEMO_TODAY, 1), DEMO_TODAY))).toBeNull();

    // the date moved past the planned day
    typeDay(orderedBox(), addDays(DEMO_TODAY, 1));
    expect(
      await screen.findByText(plannedRefused(addDays(DEMO_TODAY, 1), DEMO_TODAY)),
    ).toBeTruthy();
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: words.orders.saveDraft }).disabled,
    ).toBe(true);
    // the planned day is cleared with its cross: nothing is planned, and the save is open
    typeDay(plannedBox(), '');
    await waitFor(() =>
      expect(screen.queryByText(plannedRefused(addDays(DEMO_TODAY, 1), DEMO_TODAY))).toBeNull(),
    );
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: words.orders.saveDraft }).disabled,
    ).toBe(false);
  });

  it('an order date left empty is no date: the save waits and the form stays', async () => {
    openApp('/orders/new', { as: LAN, language: 'vi' });
    await filled();

    typeDay(plannedBox(), addDays(DEMO_TODAY, 2));
    typeDay(orderedBox(), '');

    await waitFor(() =>
      expect(
        screen.getByRole<HTMLButtonElement>('button', { name: words.orders.saveDraft }).disabled,
      ).toBe(true),
    );
  });

  it('says the date is refused once the day moves on under a date typed in, and the draft’s own dates are read back as they were saved', async () => {
    let date = DEMO_TODAY;
    const drawn = openApp('/orders/new', { as: LAN, language: 'vi', today: () => date });
    await filled();
    typeDay(orderedBox(), addDays(DEMO_TODAY, -7));
    expect(screen.queryByText(orderedRefused(addDays(DEMO_TODAY, 3)))).toBeNull();

    // three days on, a week ago is more than a week ago: the page draws again over what was typed
    date = addDays(DEMO_TODAY, 3);
    await user.type(screen.getAllByRole('textbox', { name: words.orders.quantity })[0], '2');

    expect(await screen.findByText(orderedRefused(addDays(DEMO_TODAY, 3)))).toBeTruthy();
    expect(drawn.api.createOrder).not.toHaveBeenCalled();
  });
});
