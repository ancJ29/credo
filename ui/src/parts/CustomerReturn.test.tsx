import { DEMO_ORDERS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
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
});
