import { DEMO_ORDERS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { openApp } from '../../tests/open';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const done = DEMO_ORDERS.find((one) => one.state === 'fulfilled' && one.lines.length > 1)!;

describe('the window of a customer’s return', () => {
  it('is left by “Hủy” with nothing sent', async () => {
    atWidth('wide');
    const { api } = openApp(`/orders/${done.id}`, { language: 'vi' });
    await user.click(await screen.findByRole('button', { name: words.orders.customerReturn }));
    const window = await screen.findByRole('dialog');
    await user.click(within(window).getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.returnOrder).not.toHaveBeenCalled();
  });

  it('opens empty again, so what was typed before “Hủy” is not recorded', async () => {
    atWidth('wide');
    const { api } = openApp(`/orders/${done.id}`, { language: 'vi' });
    const open = async () => {
      await user.click(await screen.findByRole('button', { name: words.orders.customerReturn }));
      return screen.findByRole('dialog');
    };
    const quantities = (window: HTMLElement) =>
      within(window).getAllByRole<HTMLInputElement>('textbox', {
        name: new RegExp(`^${words.orders.returnQuantity} ·`),
      });
    let window = await open();
    await user.type(quantities(window)[0], '1');
    await user.click(within(window).getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    window = await open();
    expect(quantities(window).map((box) => box.value)).toEqual(quantities(window).map(() => ''));
    await user.type(quantities(window)[1], '1');
    await user.click(within(window).getByRole('button', { name: words.orders.customerReturn }));
    await waitFor(() => expect(api.returnOrder).toHaveBeenCalledOnce());
    expect(vi.mocked(api.returnOrder).mock.calls[0][1].lines.map((line) => line.productId)).toEqual(
      [done.lines[1].productId],
    );
  });
});
