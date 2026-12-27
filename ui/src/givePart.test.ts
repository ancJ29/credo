import { type Order, type OrderLine } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { deliveredOf, giveOf } from './givePart';

const line = (productId: string, quantity: number): OrderLine => ({
  productId,
  code: productId,
  name: `Hàng ${productId}`,
  unit: 'bao',
  price: 1000,
  quantity,
  amount: quantity * 1000,
});
const REST = [line('a', 10), line('b', 2.5)];

describe('the give of the rest of an order', () => {
  it('part-give#3: untouched, every box holds its line’s whole rest and the give sends no lines', () => {
    const give = giveOf(REST, {}, 'vi');
    expect(give.boxes.map(({ text, bad }) => [text, bad])).toEqual([
      ['10', false],
      ['2,5', false],
    ]);
    expect(give).toMatchObject({ lines: undefined, ready: true });
  });

  it('part-give#3: a box typed less than its rest gives a part, a box at 0 or empty gives none of its line', () => {
    expect(giveOf(REST, { a: '6' }, 'vi').lines).toEqual([
      { productId: 'a', quantity: 6 },
      { productId: 'b', quantity: 2.5 },
    ]);
    expect(giveOf(REST, { a: '6', b: '0' }, 'vi').lines).toEqual([{ productId: 'a', quantity: 6 }]);
    expect(giveOf(REST, { b: ' ' }, 'vi').lines).toEqual([{ productId: 'a', quantity: 10 }]);
    expect(giveOf(REST, { a: '10', b: '2.5' }, 'en').lines).toBeUndefined();
  });

  it('part-give#3: a box that is no quantity, or passes its line’s rest, is bad and the give waits', () => {
    for (const typed of [
      { a: '11' } as Record<string, string>,
      { a: 'x' },
      { a: '-1' },
      { b: '2,501' },
    ]) {
      const give = giveOf(REST, typed, 'vi');
      expect(give.ready).toBe(false);
      expect(give.boxes.filter(({ bad }) => bad)).toHaveLength(1);
    }
  });

  it('part-give#3: a give of nothing waits, with no box bad', () => {
    const give = giveOf(REST, { a: '0', b: '' }, 'vi');
    expect(give).toMatchObject({ ready: false, lines: [] });
    expect(give.boxes.some(({ bad }) => bad)).toBe(false);
  });
});

describe('what a part of an order has delivered', () => {
  const order = (state: Order['state'], delivered: Order['delivered']) =>
    ({ state, lines: REST, delivered }) as Order;
  const part = (lines: OrderLine[]) => ({
    id: 'D',
    number: 'GH-00001',
    day: '2026-12-01',
    lines,
  });

  it('part-give#3: names each line a part took of, by how much of how much, and no other', () => {
    const done = deliveredOf(order('confirmed', [part([line('a', 6)])]));
    expect([...done]).toEqual([['a', { done: 6, all: 10, unit: 'bao' }]]);
    const both = deliveredOf(order('confirmed', [part([line('a', 10), line('b', 1.5)])]));
    expect([...both].map(([id, one]) => [id, one.done, one.all])).toEqual([
      ['a', 10, 10],
      ['b', 1.5, 2.5],
    ]);
  });

  it('part-give#3: names nothing for an order with no part, or one that is not confirmed', () => {
    expect(deliveredOf(order('confirmed', undefined)).size).toBe(0);
    expect(deliveredOf(order('confirmed', [])).size).toBe(0);
    expect(deliveredOf(order('fulfilled', [part([line('a', 10)])])).size).toBe(0);
  });
});

describe('the give of a picked line', () => {
  const picked = [
    {
      ...line('a', 10),
      picks: {
        fields: [{ key: 'size', label: { vi: 'Size', en: 'Size' } }],
        cells: [{ of: { size: 'M' }, quantity: 10 }],
      },
    },
    line('b', 2.5),
  ];

  it('is whole or none of it: a box under or over its rest is bad and says so', () => {
    for (const typed of ['6', '11']) {
      const give = giveOf(picked, { a: typed }, 'vi');
      expect(give.ready).toBe(false);
      expect(give.boxes.map(({ bad, says }) => [bad, says])).toEqual([
        [true, 'orders.pickWhole'],
        [false, undefined],
      ]);
    }
    expect(giveOf(picked, {}, 'vi')).toMatchObject({ lines: undefined, ready: true });
    expect(giveOf(picked, { a: '0' }, 'vi').lines).toEqual([{ productId: 'b', quantity: 2.5 }]);
    // a text that is no quantity says what any box says
    expect(giveOf(picked, { a: 'x' }, 'vi').boxes[0]).not.toHaveProperty('says');
  });
});
