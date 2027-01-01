import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openApp, person } from '../../../tests/open';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

// a test presses faster than a hand: a foot's or a bar's second tap is held off
beforeEach(unhurried);

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const TUNG = 'EMP-0005';
const OTHER_DRIVER = 'EMP-0006';
const OFFICE = 'EMP-0001';
const mine = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === TUNG,
)!;
const { order } = mine;
const delivered = DEMO_ORDERS.find((one) => one.state === 'fulfilled')!;
const unsent = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
const at = (one: { id: string }) => `/orders/${one.id}`;
const button = () => screen.queryByRole('link', { name: words.myDeliveries.open });
const settled = async (number: string) =>
  await screen.findByRole('heading', {
    level: 2,
    name: words.orders.orderTitle.replace('{{number}}', number),
  });

/** The driver may also read orders here, as a colleague who delivers does; the data set's own rights come back after each test. */
const tung = person(TUNG);
const first = tung.permissions;
const other = person(OTHER_DRIVER);
const second = other.permissions;
beforeEach(() => {
  tung.permissions = { ...first, 'orders.canView': true, 'orders.canEdit': true };
  other.permissions = { ...second, 'orders.canView': true };
});
afterEach(() => {
  tung.permissions = first;
  other.permissions = second;
});

describe('the order’s page leads its driver to the delivery', () => {
  it('draws none on a PC, where the driver’s page is refused', async () => {
    openApp(at(order), { as: TUNG, language: 'vi' });
    await settled(order.number);
    await screen.findByRole('group', { name: words.orders.statusMoves });

    expect(button()).toBeNull();
  });

  it.each(['phone', 'rows'] as const)(
    'draws "Mở để giao hàng" to the one who delivers it, at %s, and it opens the driver’s page',
    async (width) => {
      atWidth(width);
      openApp(at(order), { as: TUNG, language: 'vi' });
      await settled(order.number);

      const open = await screen.findByRole('link', { name: words.myDeliveries.open });
      expect(open.getAttribute('href')).toBe(`/my-deliveries/${mine.id}`);
      expect(screen.queryByRole('button', { name: words.orders.confirmSubmit })).toBeNull();
      expect(screen.queryByRole('button', { name: words.orders.sendAgainSubmit })).toBeNull();
      await user.click(open);
      expect(await screen.findByRole('button', { name: words.myDeliveries.deliver })).toBeTruthy();
    },
  );

  it('draws it to nobody else: not another driver, not the office, not a root with no person', async () => {
    for (const as of [OTHER_DRIVER, OFFICE, undefined]) {
      const drawn = openApp(at(order), { as, language: 'vi' });
      await settled(order.number);
      await waitFor(() => expect(drawn.api.me).toHaveBeenCalled());

      expect(button()).toBeNull();
      drawn.unmount();
    }
  });

  it('draws it for an order that is delivered, and for one whose delivery is gone, to nobody', async () => {
    for (const one of [delivered, unsent]) {
      const drawn = openApp(at(one), { as: TUNG, language: 'vi' });
      await settled(one.number);

      expect(button()).toBeNull();
      drawn.unmount();
    }
  });

  it('stands before the head’s “⋯”, where below a PC the urgent mark is, so that no row of moves is drawn for it alone', async () => {
    atWidth('rows');
    openApp(at(order), { as: TUNG, ownStatuses: true, language: 'vi' });

    const open = await screen.findByRole('link', { name: words.myDeliveries.open });
    const more = await screen.findByRole('button', { name: words.person.moreActs });

    expect(open.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('group', { name: words.orders.statusMoves })).toBeNull();
  });
});
