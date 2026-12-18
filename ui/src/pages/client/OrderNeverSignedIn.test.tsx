import { DEMO_ORDERS, DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openApp, person } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const TUNG = 'EMP-0005';
const OFFICE = 'EMP-0001';
const mine = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === TUNG,
)!;
const { order } = mine;
const delivered = DEMO_ORDERS.find((one) => one.state === 'fulfilled')!;
const at = (one: { id: string }) => `/orders/${one.id}`;
const said = () => words.orders.neverSignedIn.replace('{{name}}', mine.driver.name);
const settled = async (number: string) =>
  await screen.findByRole('heading', {
    level: 2,
    name: words.orders.orderTitle.replace('{{number}}', number),
  });

/** The driver is made as a person added from now on: they never signed in. */
const tung = person(TUNG);
beforeEach(() => {
  tung.signedIn = false;
});
afterEach(() => {
  delete tung.signedIn;
});

describe('an order says that its driver never signed in', () => {
  it.each(['phone', 'wide'] as const)(
    'says it to the office, at %s, with no invitation to give',
    async (width) => {
      atWidth(width);
      openApp(at(order), { as: OFFICE, language: 'vi' });
      await settled(order.number);

      expect(await screen.findByText(said())).toBeTruthy();
      expect(screen.queryByRole('button', { name: words.invite.act })).toBeNull();
    },
  );

  it('gives the owner "Gửi thông tin đăng nhập", which opens the sign-in details for the driver', async () => {
    openApp(at(order), { language: 'vi' });
    await settled(order.number);

    expect(await screen.findByText(said())).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: words.invite.act }));

    expect(
      await screen.findByRole('dialog', { name: /^Gửi thông tin đăng nhập cho .+/ }),
    ).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('says nothing once the driver has signed in, nor for a person of before, nor for an order delivered', async () => {
    delete tung.signedIn;
    const drawn = openApp(at(order), { as: OFFICE, language: 'vi' });
    await settled(order.number);
    await waitFor(() => expect(drawn.api.staffCopy).toHaveBeenCalled());
    expect(screen.queryByText(said())).toBeNull();
    drawn.unmount();

    tung.signedIn = false;
    openApp(at(delivered), { as: OFFICE, language: 'vi' });
    await settled(delivered.number);
    expect(screen.queryByText(said())).toBeNull();
  });
});
