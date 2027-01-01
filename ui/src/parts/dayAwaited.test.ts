import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { awaitedDay } from './dayAwaited';

const waiting = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
const order = { ...waiting, deliverOn: DEMO_TODAY };
const parted = {
  ...order,
  delivered: [{ lines: order.lines.slice(0, 1) }] as NonNullable<typeof order.delivered>,
};

describe('the planned day said of an order with no delivery note', () => {
  it('is said of the rest of one delivered in parts, and of none once it is done or cancelled', () => {
    expect(awaitedDay(parted, false)).toBe(DEMO_TODAY);
    expect(awaitedDay({ ...parted, state: 'fulfilled' }, false)).toBeUndefined();
    expect(awaitedDay({ ...order, state: 'cancelled' }, false)).toBeUndefined();
  });
});
