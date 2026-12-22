import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const OFFICE = 'EMP-0001';
const WAREHOUSE = 'EMP-0003';
const open = DEMO_ORDERS.find(
  (one) =>
    one.state === 'confirmed' && one.day === DEMO_TODAY && one.total! > 10 && !one.payments?.length,
)!;
const at = `/orders/${open.id}`;
const titled = () =>
  screen.findByRole('heading', {
    level: 2,
    name: words.orders.orderTitle.replace('{{number}}', open.number),
  });

beforeEach(hideByWidthNow);

describe('an order’s payment state on its page', () => {
  it('reads not paid, takes a part by transfer and reads part paid, takes the rest and reads paid, then cancels one and reads part paid again', async () => {
    atWidth('wide');
    const drawn = openApp(at, { as: OFFICE, language: 'vi' });
    await titled();
    expect(await screen.findByText(words.payments.state.unpaid)).toBeTruthy();

    // a part, by transfer
    await user.click(await screen.findByRole('button', { name: words.payments.record }));
    let window = within(await screen.findByRole('dialog'));
    const amount = window.getByRole('textbox', { name: words.payments.amount });
    await user.clear(amount);
    await user.type(amount, '1');
    await user.click(window.getByRole('radio', { name: words.payments.transfer }));
    await user.click(window.getByRole('button', { name: words.payments.record }));
    expect(await screen.findByText(words.payments.state.partial)).toBeTruthy();
    expect(drawn.api.recordPayment).toHaveBeenCalledOnce();
    expect(screen.getAllByTestId('payment')).toHaveLength(1);

    // the rest, in cash (what is left is filled in)
    await user.click(await screen.findByRole('button', { name: words.payments.record }));
    window = within(await screen.findByRole('dialog'));
    await user.click(window.getByRole('button', { name: words.payments.record }));
    expect(await screen.findByText(words.payments.state.paid)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.payments.record })).toBeNull();

    // the second payment cancelled: part paid again, and the cancelled row stays
    await user.click((await screen.findAllByRole('button', { name: words.payments.cancel }))[1]);
    window = within(await screen.findByRole('dialog'));
    await user.click(window.getByRole('button', { name: words.payments.cancelConfirm }));
    await waitFor(() => expect(screen.getByText(words.payments.state.partial)).toBeTruthy());
    expect(screen.getAllByTestId('payment')).toHaveLength(2);
  });

  it('shows the state’s words in the head to whoever sees the order, and the sums and the press only to whoever sees prices', async () => {
    atWidth('wide');
    openApp(at, { as: WAREHOUSE, language: 'vi' });
    await titled();

    expect(await screen.findByText(words.payments.state.unpaid)).toBeTruthy();
    expect(screen.queryByText(words.payments.title)).toBeNull();
    expect(screen.queryByRole('button', { name: words.payments.record })).toBeNull();
  });

  it('is drawn on a phone as well', async () => {
    atWidth('phone');
    openApp(at, { as: OFFICE, language: 'vi' });
    await titled();

    expect(await screen.findByText(words.payments.state.unpaid)).toBeTruthy();
    // the section is a closed fold on a phone, its act inside
    expect(screen.queryByRole('button', { name: words.payments.record })).toBeNull();
    await user.click(await screen.findByRole('button', { name: words.payments.title }));
    expect(await screen.findByRole('button', { name: words.payments.record })).toBeTruthy();
  });
});
