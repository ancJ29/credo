import { describe, expect, it } from 'vitest';
import { DEMO_ORDERS } from '@credo/shared/demo';
import { returnOf } from './returnLines';

const order = DEMO_ORDERS.find((one) => one.state === 'fulfilled' && one.lines.length > 1)!;
const [a, b] = order.lines;
const left = [
  { productId: a.productId, quantity: 3 },
  { productId: b.productId, quantity: 0.5 },
];
const read = (typed: Parameters<typeof returnOf>[2]) => returnOf(order.lines, left, typed, 'vi');

describe('the boxes of a customer’s return', () => {
  it('customer-return: names each product left with its boxes as typed, and returns nothing while nothing is typed', () => {
    const none = read({});
    expect(
      none.boxes.map(({ productId, left: room, quantity, good }) => [
        productId,
        room,
        quantity,
        good,
      ]),
    ).toEqual([
      [a.productId, 3, '', ''],
      [b.productId, 0.5, '', ''],
    ]);
    expect(none).toMatchObject({ lines: [], ready: false });
  });

  it('customer-return: reads a quantity as the language writes it, an empty good box as nothing good, and leaves out a line returned 0', () => {
    const got = read({
      [a.productId]: { quantity: '1,5', good: '' },
      [b.productId]: { quantity: '0' },
    });
    expect(got.lines).toEqual([{ productId: a.productId, quantity: 1.5, good: 0 }]);
    expect(got.ready).toBe(true);
    expect(read({ [a.productId]: { quantity: '2', good: '1.5' } }).lines).toEqual([
      { productId: a.productId, quantity: 2, good: 1.5 },
    ]);
  });

  it('customer-return: refuses a box that is no quantity, a return past what is left, more good than came back and good with nothing returned', () => {
    const flags = (typed: Parameters<typeof returnOf>[2]) =>
      read(typed).boxes.map(({ badQuantity, badGood }) => [badQuantity, badGood]);
    expect(flags({ [a.productId]: { quantity: 'x' } })[0]).toEqual([true, false]);
    expect(flags({ [a.productId]: { quantity: '3,001' } })[0]).toEqual([true, false]);
    expect(flags({ [a.productId]: { quantity: '1', good: '2' } })[0]).toEqual([false, true]);
    expect(flags({ [a.productId]: { quantity: '1', good: 'x' } })[0]).toEqual([false, true]);
    expect(flags({ [a.productId]: { good: '1' } })[0]).toEqual([false, true]);
    expect(flags({ [a.productId]: { quantity: '1000000' } })[0]).toEqual([true, false]);
    for (const typed of [
      { [a.productId]: { quantity: 'x' } },
      { [a.productId]: { quantity: '1', good: '2' } },
    ]) {
      expect(read(typed)).toMatchObject({ lines: [], ready: false });
    }
  });
});
