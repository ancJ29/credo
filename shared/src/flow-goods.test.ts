import { describe, expect, it } from 'vitest';
import { DEMO_ORDERS, DEMO_OWN_STATUSES, DEMO_PREPARED, DEMO_WAREHOUSE } from './demo';
import { flowKey, type FlowPress, run } from './flow';
import { DEFAULT_FLOW } from './orders-flow';
import { correctable, mayReopen, type Order } from './orders';
import { GOODS, type GoodsWord } from './flow-config';
import {
  goodsAt,
  goodsWordIsValid,
  groupsDifference,
  keepsStock,
  withoutGoods,
} from './flow-goods';
import { FLOW_KINDS } from './kinds';

const WORDS = Object.keys(GOODS) as GoodsWord[];
const LINES = [
  { item: 'a', quantity: 3 },
  { item: 'b', quantity: 0.25 },
];

/** One group of lines at a word moved to another. */
const moved = (from: GoodsWord, before: typeof LINES, to: GoodsWord, after: typeof LINES) =>
  groupsDifference([{ lines: before, word: from }], [{ lines: after, word: to }]);

describe('the three words of goods', () => {
  it('own-stock#S1: each word to each other gives its difference per item in thousandths, a word to itself none', () => {
    for (const from of WORDS) {
      for (const to of WORDS) {
        const items = moved(from, LINES, to, LINES);
        if (from === to) {
          expect(items).toEqual([]);
          continue;
        }
        const hand = GOODS[to].hand - GOODS[from].hand;
        const held = GOODS[to].held - GOODS[from].held;
        expect(items, `${from} to ${to}`).toEqual([
          { item: 'a', hand: hand * 3000, held: held * 3000 },
          { item: 'b', hand: hand * 250, held: held * 250 },
        ]);
      }
    }
    expect(moved('free', [], 'held', [{ item: 'a', quantity: 0.001 }])).toEqual([
      { item: 'a', hand: 0, held: 1 },
    ]);
  });

  it('own-stock#S1: lines that change with the word are the new over the new less the old over the old, and a line twice adds', () => {
    expect(
      moved('held', [{ item: 'a', quantity: 2 }], 'out', [
        { item: 'a', quantity: 1 },
        { item: 'a', quantity: 1 },
        { item: 'c', quantity: 1 },
      ]),
    ).toEqual([
      { item: 'a', hand: -2000, held: -2000 },
      { item: 'c', hand: -1000, held: 0 },
    ]);
  });

  it('own-stock#S1: tells its words from anything else', () => {
    expect(WORDS.every((word) => goodsWordIsValid(word))).toBe(true);
    for (const other of ['in', 'toString', '', 1, null, undefined])
      expect(goodsWordIsValid(other)).toBe(false);
  });

  it('own-stock#S1: places an order at each status as the company chose, and free where it chose nothing or the stage holds none', () => {
    const at = (config: typeof DEMO_PREPARED, status: string) =>
      goodsAt(FLOW_KINDS, config, 'order', status);
    expect(
      ['draft', 'confirmed', 'on-the-way', 'fulfilled', 'cancelled'].map((s) =>
        at(DEMO_OWN_STATUSES, s),
      ),
    ).toEqual(['free', 'held', 'held', 'out', 'free']);
    expect(
      ['confirmed', 'prepared', 'on-the-way', 'fulfilled'].map((s) => at(DEMO_PREPARED, s)),
    ).toEqual(['free', 'held', 'out', 'out']);
    expect(at(DEFAULT_FLOW, 'confirmed')).toBe('free');
    expect(at(DEFAULT_FLOW, 'nowhere')).toBe('free');
    // a word the stage does not allow, or none this version knows, is free
    const odd = {
      ...DEMO_PREPARED,
      kinds: {
        ...DEMO_PREPARED.kinds,
        order: { ...DEMO_PREPARED.kinds.order, goods: { fulfilled: 'free', confirmed: 'in' } },
      },
    };
    expect([at(odd, 'fulfilled'), at(odd, 'confirmed')]).toEqual(['free', 'free']);
    // a delivery declares no goods
    expect(goodsAt(FLOW_KINDS, DEMO_PREPARED, 'request', 'waiting')).toBe('free');
  });
});

describe('a company that keeps stock', () => {
  it('part-give#10: is one whose orders’ table holds a word other than free', () => {
    expect(keepsStock(DEMO_PREPARED)).toBe(true);
    expect(keepsStock(DEFAULT_FLOW)).toBe(false);
    expect(
      keepsStock({
        kinds: { order: { statuses: [], moves: [], goods: { draft: 'free' } } },
        rules: [],
      }),
    ).toBe(false);
    expect(keepsStock({ kinds: {}, rules: [] })).toBe(false);
  });
});

describe('the goods of a record in parts', () => {
  it('part-goods#1: the three groups sum, each at its word, the new over the old, an item left as it was not named', () => {
    const lines = (quantity: number) => [{ item: 'a', quantity }];
    // six on their way and four held back, then six gone for good and four held: the six stay out of the warehouse
    expect(
      groupsDifference(
        [
          { lines: lines(6), word: 'out' },
          { lines: lines(4), word: 'held' },
        ],
        [
          { lines: lines(4), word: 'held' },
          { lines: lines(6), word: 'out' },
        ],
      ),
    ).toEqual([]);
    expect(
      groupsDifference(
        [{ lines: lines(6), word: 'out' }],
        [
          { lines: lines(6), word: 'out' },
          { lines: lines(4), word: 'held' },
        ],
      ),
    ).toEqual([{ item: 'a', hand: 0, held: 4000 }]);
  });
});

describe('the statuses while a company keeps no stock', () => {
  it('stock-steps#1: carry no goods table of any kind, and leave the rest and the stored config as they are', () => {
    const bare = withoutGoods(DEMO_PREPARED);
    expect(Object.values(bare.kinds).every((kind) => kind.goods === undefined)).toBe(true);
    expect(bare.rules).toBe(DEMO_PREPARED.rules);
    expect(bare.kinds['order']?.statuses).toEqual(DEMO_PREPARED.kinds['order']?.statuses);
    expect(DEMO_PREPARED.kinds['order']?.goods).toBeDefined();
    expect(keepsStock(bare)).toBe(false);
  });

  it('stock-steps#1: a config with no table is given as it is', () => {
    expect(withoutGoods(DEFAULT_FLOW)).toBe(DEFAULT_FLOW);
  });
});

describe('an order with no products', () => {
  const link = { id: 'note', number: 'GH-1', day: '2026-11-05', driver: { id: 'd', name: 'D' } };
  const { goods: _word, ...base } = DEMO_ORDERS.find((one) => one.state === 'confirmed')!;
  const line = { ...base.lines[0], quantity: 3 };
  const order = (over: object = {}) => ({ ...base, lines: [], request: null, ...over }) as Order;
  const note = { id: link.id, state: 'waiting', order: { id: base.id }, lines: [] };

  /** A press on the order, or on its note, as stored: the order it leaves and what moved of each item. */
  const pressed = (
    stored: Order,
    press: FlowPress,
    config = DEMO_WAREHOUSE,
    held: object = note,
  ) => {
    const done = run(
      FLOW_KINDS,
      config,
      new Map([
        [flowKey('order', stored.id), { kind: 'order', record: stored }],
        [flowKey('request', note.id), { kind: 'request', record: { ...note, ...held } }],
      ]),
      [press],
    );
    if ('refused' in done) throw new Error(done.refused.reason);
    return {
      order: done.writes.find(({ kind }) => kind === 'order')!.record,
      goods: done.goods.map(({ from, to, items }) => ({ from, to, items })),
    };
  };
  const typed = (stored: Order, lines: Order['lines']): FlowPress => ({
    kind: 'order',
    id: stored.id,
    touch: { ...stored, lines },
  });

  it('order-goods#1: holds nothing set aside at any status, says `out` once it leaves, and its products typed later are set aside once', () => {
    const draft = order({ state: 'draft' });
    const confirmed = pressed(draft, {
      kind: 'order',
      id: draft.id,
      button: 'confirm',
      next: draft,
    });
    expect(confirmed.order).not.toHaveProperty('goods');
    expect(confirmed.goods).toEqual([]);
    for (const status of ['prepared', 'on-the-way']) {
      const moved = pressed(order({ status: status === 'prepared' ? undefined : 'prepared' }), {
        kind: 'order',
        id: draft.id,
        move: status,
      });
      expect(moved.order.goods, status).toBe(status === 'on-the-way' ? 'out' : undefined);
      expect(moved.goods, status).toEqual([]);
    }
    const lined = pressed(order(), typed(order(), [line]));
    expect(lined.order.goods).toBe('held');
    expect(lined.goods).toEqual([
      { from: 'free', to: 'held', items: [{ item: line.productId, hand: 0, held: 3000 }] },
    ]);
  });

  it('order-goods#2: one stored with a word may be put right, and settles with no figure moved by what it never held', () => {
    for (const goods of ['held', 'out'] as const) {
      const stored = order({ goods });
      expect(correctable(stored, undefined), goods).toBe(true);
      expect(correctable(order({ goods, lines: [line] }), undefined), goods).toBe(false);
      const lined = pressed(stored, typed(stored, [line]));
      expect(lined.goods, goods).toEqual([
        { from: 'free', to: 'held', items: [{ item: line.productId, hand: 0, held: 3000 }] },
      ]);
      const gone = pressed(stored, {
        kind: 'order',
        id: stored.id,
        button: 'cancel',
        next: stored,
      });
      expect(gone.order, goods).not.toHaveProperty('goods');
      expect(gone.order, goods).not.toHaveProperty('returning');
      expect(gone.goods, goods).toEqual([]);
    }
  });

  it('order-goods#3: one stored as out, its delivery note cancelled, asks for nothing back', () => {
    const stored = order({ goods: 'out', request: link });
    const freed = pressed(stored, { kind: 'request', id: note.id, button: 'cancel', next: note });
    expect(freed.order).not.toHaveProperty('returning');
    expect(freed.order).not.toHaveProperty('goods');
    expect(freed.goods).toEqual([]);
  });

  it('order-goods#5: one whose goods have left with the driver does not go back to draft until its note is cancelled, stock kept or turned off meanwhile', () => {
    const given = order({ status: 'prepared', request: link });
    expect(mayReopen(given)).toBe(true);
    const setOff = pressed(given, { kind: 'request', id: note.id, move: 'picked-up' });
    const out = setOff.order as Order;
    expect(out).toMatchObject({ status: 'on-the-way', goods: 'out' });
    expect(setOff.goods).toEqual([]);
    expect(mayReopen(out)).toBe(false);
    const memo: FlowPress = { kind: 'order', id: out.id, touch: { ...out, memo: 'gọi trước' } };
    expect(pressed(out, memo, withoutGoods(DEMO_WAREHOUSE)).order.goods).toBe('out');
    const cancel: FlowPress = { kind: 'request', id: note.id, button: 'cancel', next: note };
    const freed = pressed(out, cancel, DEMO_WAREHOUSE, { status: 'picked-up' });
    expect(freed.order).not.toHaveProperty('goods');
    expect(freed.order).not.toHaveProperty('returning');
    expect(freed.goods).toEqual([]);
    expect(mayReopen(freed.order as Order)).toBe(true);
  });

  it('order-goods#4: an order whose last line is taken off gives back what it held', () => {
    const stored = order({ lines: [line], goods: 'held' });
    const emptied = pressed(stored, typed(stored, []));
    expect(emptied.order).not.toHaveProperty('goods');
    expect(emptied.goods).toEqual([
      { from: 'held', to: 'free', items: [{ item: line.productId, hand: 0, held: -3000 }] },
    ]);
  });
});
