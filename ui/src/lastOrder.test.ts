import { addDays, customerIdOf, type Order, type OrderDoc } from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY, demoId } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { customerOrders, lastOrder } from './lastOrder';

const base = DEMO_ORDERS.find(
  (one) => customerIdOf(one.customer) !== null && one.lines.length > 0,
)!;
const mine = customerIdOf(base.customer)!;
const sold = new Set(base.lines.map((line) => line.productId));

const doc = (n: number, over: Partial<Order> = {}): OrderDoc => ({
  v: demoId(n),
  record: { ...base, number: `DH-${n}`, day: DEMO_TODAY, ...over },
});
const yesterday = addDays(DEMO_TODAY, -1);

describe('a customer’s last order', () => {
  it('is the newest confirmed or delivered one of theirs, whatever order the day holds them in', () => {
    const older = doc(1, { day: yesterday });
    const first = doc(2, { state: 'confirmed' });
    const later = doc(3);

    expect(lastOrder([[first, later], [older]], mine, sold)).toEqual({ order: later });
    expect(lastOrder([[], [older]], mine, sold)).toEqual({ order: older });
  });

  it.each<[string, Partial<Order>]>([
    ['a draft', { state: 'draft' }],
    ['a cancelled one', { state: 'cancelled' }],
    ['one by message alone', { lines: [] }],
    ['one with no product still listed', { lines: [{ ...base.lines[0], productId: demoId(1) }] }],
    ['another customer’s', { customer: { ...base.customer, id: demoId(2) } }],
  ])('passes over %s', (_what, over) => {
    const older = doc(1, { day: yesterday });

    expect(lastOrder([[doc(2, over)], [older]], mine, sold)).toEqual({ order: older });
  });

  it('gives no older order over a day not read', () => {
    expect(lastOrder([[], undefined, [doc(1)]], mine, sold)).toEqual({ unread: 1 });
    // a day not read behind the order found says nothing against it
    expect(lastOrder([[doc(1)], undefined], mine, sold)).toEqual({ order: doc(1) });
  });

  it('is none where every day is read and holds none', () => {
    expect(lastOrder([[], []], mine, sold)).toBeNull();
  });
});

describe('a customer’s orders a copy is made of', () => {
  it('are newest first, and none older than the first day not read', () => {
    const [a, b, c] = [doc(1), doc(2), doc(3, { day: yesterday })];

    expect(customerOrders([[a, b], [c]], mine, sold)).toEqual({ orders: [b, a, c], unread: null });
    expect(customerOrders([[a], undefined, [c]], mine, sold)).toEqual({ orders: [a], unread: 1 });
  });

  it('hold one of words alone only where the company takes orders by message', () => {
    const spoken = doc(1, { lines: [], message: { text: 'như lần trước' } });

    expect(customerOrders([[spoken]], mine, sold).orders).toEqual([]);
    expect(customerOrders([[spoken]], mine, sold, true).orders).toEqual([spoken]);
    // photos alone are not copied
    const photos = doc(2, { lines: [], message: { photos: ['ph'] } });
    expect(customerOrders([[photos]], mine, sold, true).orders).toEqual([]);
  });
});
