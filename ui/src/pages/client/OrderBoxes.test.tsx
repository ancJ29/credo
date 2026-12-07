import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { choose } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { createI18n, DICTIONARIES } from '../../i18n';
import { SendForm } from '../../parts/OrderParts';

const words = DICTIONARIES.vi;
const DRIVER = 'EMP-0005 · Võ Thanh Tùng';
const draftToday = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;

describe('the driver box of a step that sends', () => {
  it('hands on no driver, never null, when the chosen driver is pressed off (a drop-down that lets a chosen option go)', async () => {
    const user = userEvent.setup({ delay: null });
    const onDriver = vi.fn();
    // Mantine's own default, not the app's theme: here a chosen option can be pressed off.
    render(
      <MantineProvider env="test">
        <I18nextProvider i18n={createI18n('vi')}>
          <SendForm
            drivers={[{ id: 'd1', code: 'EMP-0005', name: 'Võ Thanh Tùng' }]}
            driverId="d1"
            day={DEMO_TODAY}
            minDay={DEMO_TODAY}
            onDriver={onDriver}
            onDay={() => {}}
          />
        </I18nextProvider>
      </MantineProvider>,
    );

    await choose(user, screen.getByRole('combobox', { name: words.orders.driver }), DRIVER);

    expect(onDriver).toHaveBeenCalledExactlyOnceWith('');
  });

  it('keeps the driver on a second press of the chosen driver, and Confirm stays on', async () => {
    openApp(`/orders/${draftToday.day}/${draftToday.id}`, { as: 'EMP-0001', language: 'vi' });
    const user = userEvent.setup({ delay: null });
    const box = await screen.findByRole('combobox', { name: words.orders.driver });
    const confirm = screen.getByRole('button', { name: words.orders.confirmSubmit });
    expect(confirm.hasAttribute('disabled')).toBe(true);

    await choose(user, box, DRIVER);
    expect((box as HTMLInputElement).value).toBe(DRIVER);
    expect(confirm.hasAttribute('disabled')).toBe(false);

    await choose(user, box, DRIVER);

    expect((box as HTMLInputElement).value).toBe(DRIVER);
    expect(confirm.hasAttribute('disabled')).toBe(false);
  });
});
