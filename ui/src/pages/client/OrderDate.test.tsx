import { addDays, filedKindOf, madeOn } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { hideByWidthNow } from '../../../tests/width';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const CUSTOMER = DEMO_CUSTOMERS[0];
const PRODUCT = DEMO_PRODUCTS[0];

beforeEach(hideByWidthNow);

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
