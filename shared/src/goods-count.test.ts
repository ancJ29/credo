import { describe, expect, it } from 'vitest';
import { demoId } from './demo';
import { REPACK_RULE } from './flow-read';
import {
  answerLands,
  answersOf,
  correctionTo,
  countReplaces,
  giveOf,
  hereOf,
  mayCount,
  shortWithin,
  withoutShort,
} from './goods-count';
import { flowOfLine, type Line } from './line';
import { afterPart, givenUpSchema, type Order, orderSchema, restOf } from './orders';

const look = (word: string) => ({ word: { vi: word, en: word } });
const LINE: Line = {
  steps: [
    { key: 'found', ...look('found') },
    { key: 'short', aside: true, ...look('short') },
    { key: 'counted', ...look('counted') },
    { key: 'awaited', aside: true, ...look('awaited') },
  ],
  rest: 'awaited',
  count: 'found',
};
const flow = flowOfLine(LINE);
const { count: _count, ...UNCOUNTING } = LINE;
const plain = flowOfLine(UNCOUNTING);

const SHIRT = demoId(1);
const BRA = demoId(2);
const fields = [{ key: 'size', label: { vi: 'Cỡ', en: 'Size' } }];
const size = (value: string, quantity: number) => ({ of: { size: value }, quantity });
const shirt = {
  productId: SHIRT,
  code: 'AT-02',
  name: 'Áo thun',
  unit: 'cái',
  price: 1000,
  quantity: 50,
  amount: 50_000,
  picks: { fields, cells: [size('M', 20), size('L', 30)] },
};
const bra = {
  productId: BRA,
  code: 'AB-01',
  name: 'Áo bra',
  unit: 'cái',
  price: 500,
  quantity: 10,
  amount: 5000,
};

const order = (more: Partial<Order> = {}): Order => ({
  id: `O20261230${demoId(9)}`,
  number: 'DH-261230-001',
  day: '2026-12-30',
  state: 'confirmed',
  status: 'found',
  customer: { walkIn: true, name: 'p1', extra: {} },
  lines: [shirt, bra],
  total: 55_000,
  request: null,
  madeAt: 1,
  extra: {},
  ...more,
});

const SHORT = [
  { productId: SHIRT, quantity: 8, cells: [size('L', 8)] },
  { productId: BRA, quantity: 10 },
];
const counted = (more: Partial<Order> = {}) =>
  order({
    status: 'short',
    count: { at: 1, by: { id: null, name: 'p2' }, short: SHORT },
    ...more,
  });

describe('a give of goods that were counted', () => {
  it('never carries more than was counted, sent with lines or with none', () => {
    const here = giveOf(flow, counted(), undefined)!;
    expect(here).toEqual([
      {
        ...shirt,
        quantity: 42,
        amount: 42_000,
        picks: { fields, cells: [size('M', 20), size('L', 22)] },
      },
    ]);
    expect(giveOf(flow, counted(), [{ productId: BRA, quantity: 1 }])).toBeNull();
    const more = { productId: SHIRT, quantity: 43, cells: [size('M', 20), size('L', 23)] };
    expect(giveOf(flow, counted(), [more])).toBeNull();
    const moved = { productId: SHIRT, quantity: 23, cells: [size('L', 23)] };
    expect(giveOf(flow, counted(), [moved])).toBeNull();
    expect(
      giveOf(flow, counted(), [{ productId: SHIRT, quantity: 5, cells: [size('M', 5)] }]),
    ).toMatchObject([{ quantity: 5 }]);
    const none = counted({
      count: {
        at: 1,
        by: { id: null, name: 'p2' },
        short: [{ productId: SHIRT, quantity: 50, cells: shirt.picks.cells }, SHORT[1]],
      },
    });
    expect(giveOf(flow, none, undefined)).toBeNull();
    // a company that counts nothing, and an order never counted: the whole rest, as ever
    expect(giveOf(plain, counted(), undefined)).toEqual([shirt, bra]);
    expect(giveOf(flow, order(), undefined)).toEqual([shirt, bra]);
  });

  it('leaves the rest once its part is delivered, to be counted again, and the parts add up', () => {
    const first = giveOf(flow, counted(), undefined)!;
    const note = { id: `D20261230${demoId(8)}`, number: 'GH-1', day: '2026-12-31', lines: first };
    const left = afterPart(
      counted({
        request: {
          id: note.id,
          number: note.number,
          day: note.day,
          driver: { id: demoId(7), code: 'NV-1', name: 'p3' },
          after: 'awaited',
        },
      }),
      note,
    );
    expect(left.count).toBeUndefined();
    expect(left.status).toBe('awaited');
    const rest = restOf(left);
    expect(rest.map(({ quantity }) => quantity)).toEqual([8, 10]);
    expect(hereOf(flow, left)).toEqual(rest);
    const amounts = [...first, ...rest].reduce((sum, one) => sum + one.amount!, 0);
    expect(amounts).toBe(left.total);
  });
});

describe('an order whose customer goes without what is short', () => {
  it('lowers its lines and total, drops a line gone whole and keeps what went, with no price', () => {
    const lowered = withoutShort(flow, counted());
    expect(lowered.lines).toEqual([
      {
        ...shirt,
        quantity: 42,
        amount: 42_000,
        picks: { fields, cells: [size('M', 20), size('L', 22)] },
      },
    ]);
    expect(lowered.total).toBe(42_000);
    expect(lowered.count).toMatchObject({ short: [], answer: 'drop' });
    expect(hereOf(flow, lowered)).toEqual(lowered.lines);
    expect(lowered.givenUp).toEqual([
      {
        productId: SHIRT,
        code: 'AT-02',
        name: 'Áo thun',
        unit: 'cái',
        quantity: 8,
        picks: { fields, cells: [size('L', 8)] },
      },
      { productId: BRA, code: 'AB-01', name: 'Áo bra', unit: 'cái', quantity: 10 },
    ]);
    expect(givenUpSchema.safeParse({ ...lowered.givenUp![1], price: 500 }).success).toBe(false);
    expect(orderSchema.safeParse(lowered).success).toBe(true);
  });

  it('adds what goes later to what went before, cell by cell', () => {
    const once = withoutShort(flow, counted());
    const again = withoutShort(flow, {
      ...once,
      count: {
        at: 2,
        by: { id: null, name: 'p2' },
        short: [{ productId: SHIRT, quantity: 3, cells: [size('L', 2), size('M', 1)] }],
      },
    });
    expect(again.givenUp![0]).toMatchObject({
      quantity: 11,
      picks: { cells: [size('L', 10), size('M', 1)] },
    });
    expect(again.lines[0].quantity).toBe(39);
  });

  it('leaves a product that is all there as it is, and adds up what goes of one with no sizes', () => {
    const braShort = (quantity: number) => ({
      at: 2,
      by: { id: null, name: 'p2' },
      short: [{ productId: BRA, quantity }],
    });
    const once = withoutShort(flow, counted({ count: braShort(4) }));
    expect(once.lines[0]).toEqual(shirt);
    const again = withoutShort(flow, { ...once, count: braShort(1) });
    expect(again.givenUp).toMatchObject([{ productId: BRA, quantity: 5 }]);
    const sizes = (cells: ReturnType<typeof size>[], quantity: number) => ({
      at: 3,
      by: { id: null, name: 'p2' },
      short: [{ productId: SHIRT, quantity, cells }],
    });
    const large = withoutShort(flow, counted({ count: sizes([size('L', 1)], 1) }));
    const medium = withoutShort(flow, { ...large, count: sizes([size('M', 2)], 2) });
    expect(medium.givenUp![0].picks!.cells).toEqual([size('L', 1), size('M', 2)]);
  });

  it('keeps no total where no line had a price', () => {
    const { total: _total, ...unpriced } = counted({
      lines: [
        {
          productId: BRA,
          code: 'AB-01',
          name: 'Áo bra',
          unit: 'cái',
          quantity: 12,
        },
      ],
      count: {
        at: 1,
        by: { id: null, name: 'p2' },
        short: [{ productId: BRA, quantity: 2 }],
      },
    });
    expect(withoutShort(flow, unpriced)).not.toHaveProperty('total');
    expect(withoutShort(flow, unpriced).lines[0]).toMatchObject({ quantity: 10 });
  });
});

describe('the count in place of the moves by hand', () => {
  it('takes the four moves, and leaves them to an order with no products and a company that counts nothing', () => {
    const four = [
      ['found', 'counted'],
      ['found', 'short'],
      ['short', 'counted'],
      ['short', 'found'],
    ];
    for (const [from, to] of four) {
      expect(countReplaces(flow, order({ status: from }), to), `${from}>${to}`).toBe(true);
      expect(countReplaces(flow, order({ status: from, lines: [] }), to)).toBe(false);
      expect(countReplaces(plain, order({ status: from }), to)).toBe(false);
    }
    expect(countReplaces(flow, order(), 'confirmed')).toBe(false);
    expect(countReplaces(flow, order({ status: 'counted' }), 'found')).toBe(false);
  });

  it('counts at the counting step and beside it alone, goods at hand', () => {
    expect(mayCount(flow, order())).toBe(true);
    expect(mayCount(flow, order({ status: 'short' }))).toBe(true);
    for (const more of [
      { status: 'counted' },
      { state: 'draft' as const },
      { lines: [] },
      { returning: true as const },
      { outside: { how: 'counter' as const } },
      { request: {} as Order['request'] },
    ]) {
      expect(mayCount(flow, order(more)), JSON.stringify(more)).toBe(false);
    }
    expect(mayCount(plain, order())).toBe(false);
  });

  it('takes a shortage only within what is left, size by size', () => {
    expect(shortWithin(order(), SHORT)).toBe(true);
    for (const bad of [
      [{ productId: demoId(5), quantity: 1 }],
      [{ productId: BRA, quantity: 11 }],
      [{ productId: BRA, quantity: 1, cells: [size('M', 1)] }],
      [{ productId: SHIRT, quantity: 1 }],
      [{ productId: SHIRT, quantity: 31, cells: [size('L', 31)] }],
    ]) {
      expect(shortWithin(order(), bad), JSON.stringify(bad)).toBe(false);
    }
  });
});

describe('the answers to a shortage', () => {
  it('offers what can be done with what is there', () => {
    expect(answersOf(flow, counted())).toEqual(['part', 'wait', 'drop']);
    const nothing = counted({ lines: [bra], total: 5000 });
    expect(answersOf(flow, nothing)).toEqual(['wait']);
    const { rest: _rest, ...noRest } = LINE;
    expect(answersOf(flowOfLine(noRest), counted())).toEqual(['part', 'drop']);
    expect(answersOf(flow, order())).toEqual([]);
    expect(answersOf(flow, counted({ returning: true }))).toEqual([]);
    expect(answersOf(plain, counted())).toEqual([]);
    expect((['part', 'wait', 'drop'] as const).map((answer) => answerLands(flow, answer))).toEqual([
      'counted',
      'awaited',
      'counted',
    ]);
  });
});

describe('where a correction takes an order counted short', () => {
  const other = [{ ...shirt, quantity: 49 }, bra];
  const back = { status: 'found', rule: REPACK_RULE };

  it('to the counting step from past it and from the side step, with other goods', () => {
    for (const status of ['counted', 'short', 'awaited']) {
      expect(correctionTo(flow, counted({ status }), other, undefined, false)).toEqual(back);
    }
  });

  it('nowhere: same goods, standing there, nothing short, never counted, no counting step', () => {
    const past = counted({ status: 'counted' });
    expect(correctionTo(flow, past, past.lines, undefined, false)).toBeUndefined();
    expect(correctionTo(flow, counted({ status: 'found' }), other, null, false)).toBeUndefined();
    const whole = { at: 1, by: { id: null, name: 'p2' }, short: [] };
    for (const one of [order({ status: 'counted', count: whole }), order({ status: 'counted' })]) {
      expect(correctionTo(flow, one, other, undefined, false)).toBeUndefined();
    }
    expect(correctionTo(plain, past, other, undefined, false)).toBeUndefined();
  });

  it('to the first step where the company repacks, as before', () => {
    const past = counted({ status: 'counted' });
    expect(correctionTo(flow, past, other, undefined, true)).toEqual({
      status: 'confirmed',
      rule: REPACK_RULE,
    });
  });
});
