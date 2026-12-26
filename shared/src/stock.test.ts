import { describe, expect, it } from 'vitest';
import { TAGS_PER_CALL } from './c-storage';
import { newFiledId } from './ids';
import { stamped } from './schema-forms';
import {
  countRequestSchema,
  foldGoods,
  movesOfProduct,
  STOCK_KIND,
  STOCK_MAX,
  STOCK_MOVE_KIND,
  type StockMove,
  holdsOfProduct,
  receivedBy,
  receiveRequestSchema,
  stockCauseSchema,
  stockAfter,
  stockKept,
  stockMoveSchema,
  stockReplySchema,
  STOCK_DAYS,
  stockSchema,
  storedStockMovesSchema,
  storedStockSchema,
} from './stock';

const A = '01ARYZ6S41TSV4RRFFQ69G5FAV';
const B = '01BX5ZZKBKACTAV9WEVGEMMVRY';
const by = { id: A, code: 'OFFICE', name: 'An' };
const move = (at: number, items: StockMove['items'], over: Partial<StockMove> = {}): StockMove => ({
  id: newFiledId('stockMoves', '2026-12-16', at.toString(32).toUpperCase().padStart(26, '0')),
  cause: { kind: 'count' },
  by,
  at,
  from: null,
  to: null,
  items,
  ...over,
});

describe('The figures a list of changes leaves', () => {
  it('own-stock#1: a product with no record starts at 0 and 0, and the change is each figure’s difference with the figures it left', () => {
    const { stock, items } = stockAfter([], [{ product: A, hand: 10_000, held: 0 }]);
    expect(stock).toEqual([{ id: A, hand: 10_000, held: 0 }]);
    expect(items).toEqual([{ product: A, hand: 10_000, held: 0, handNow: 10_000, heldNow: 0 }]);
  });

  it('own-stock#1: works from the record held, leaves the records a change does not name out, and never moves a figure it was not told to', () => {
    const records = [
      { id: A, hand: 10_000, held: 3_000 },
      { id: B, hand: 5_000, held: 0 },
    ];
    const { stock, items } = stockAfter(records, [{ product: A, hand: 0, held: -3_000 }]);
    expect(stock).toEqual([{ id: A, hand: 10_000, held: 0 }]);
    expect(items).toEqual([{ product: A, hand: 0, held: -3_000, handNow: 10_000, heldNow: 0 }]);
    expect(records[0]).toEqual({ id: A, hand: 10_000, held: 3_000 });
  });

  it('own-stock#11: two changes of one product fold in turn, so the second leaves the figure after the first, and one record is left for it', () => {
    const { stock, items } = stockAfter(
      [{ id: A, hand: 10_000, held: 0 }],
      [
        { product: A, hand: -3_000, held: 0 },
        { product: B, hand: 0, held: 2_000 },
        { product: A, hand: -2_000, held: 1_000 },
      ],
    );
    expect(items.map(({ handNow, heldNow }) => [handNow, heldNow])).toEqual([
      [7_000, 0],
      [0, 2_000],
      [5_000, 1_000],
    ]);
    expect(stock).toEqual([
      { id: A, hand: 5_000, held: 1_000 },
      { id: B, hand: 0, held: 2_000 },
    ]);
  });

  it('own-stock#1: leaves a figure below zero as it is, a shortage refusing nothing', () => {
    const { items } = stockAfter(
      [{ id: A, hand: 1_000, held: 0 }],
      [{ product: A, hand: -4_000, held: 2_000 }],
    );
    expect(items[0]).toMatchObject({ handNow: -3_000, heldNow: 2_000 });
  });

  it('own-stock#1: leaves nothing for no change', () => {
    expect(stockAfter([{ id: A, hand: 1, held: 1 }], [])).toEqual({ stock: [], items: [] });
  });
});

describe('The orders that hold a product’s goods', () => {
  const O1 = newFiledId('orders', '2026-12-16', A);
  const O2 = newFiledId('orders', '2026-12-16', B);
  const hold = (order: string, number: string, held: number, product = A) => ({
    product,
    hand: 0,
    held,
    order: { id: order, number },
  });

  it('held-for#1: an order that holds is kept on the record with its part, and the part follows the order’s next changes', () => {
    const first = stockAfter([], [hold(O1, 'DH-1', 3_000)]).stock;
    expect(first).toEqual([
      { id: A, hand: 0, held: 3_000, holds: [{ id: O1, number: 'DH-1', held: 3_000 }] },
    ]);
    const more = stockAfter(first, [hold(O1, 'DH-1', 2_000)]).stock;
    expect(more[0].holds).toEqual([{ id: O1, number: 'DH-1', held: 5_000 }]);
  });

  it('held-for#1: a hold taken off leaves the list, a second order keeps its own, and two changes in one press fold in turn', () => {
    const records = stockAfter([], [hold(O1, 'DH-1', 3_000), hold(O2, 'DH-2', 1_000)]).stock;
    expect(records[0].holds).toEqual([
      { id: O1, number: 'DH-1', held: 3_000 },
      { id: O2, number: 'DH-2', held: 1_000 },
    ]);
    expect(stockAfter(records, [hold(O1, 'DH-1', 500)]).stock[0].holds).toEqual([
      { id: O1, number: 'DH-1', held: 3_500 },
      { id: O2, number: 'DH-2', held: 1_000 },
    ]);
    const left = stockAfter(records, [{ ...hold(O1, 'DH-1', -3_000), hand: -3_000 }]).stock;
    expect(left).toEqual([
      { id: A, hand: -3_000, held: 1_000, holds: [{ id: O2, number: 'DH-2', held: 1_000 }] },
    ]);
    const none = stockAfter(left, [hold(O2, 'DH-2', -1_000)]).stock;
    expect(none).toEqual([{ id: A, hand: -3_000, held: 0 }]);
  });

  it('held-for#1: a count, or a change that names no order, leaves the holds as they are, and a record keeps every other field', () => {
    const kept = {
      id: A,
      hand: 5_000,
      held: 3_000,
      holds: [{ id: O1, number: 'DH-1', held: 3_000 }],
      schemaVersion: STOCK_KIND.forms[0].version,
    };
    expect(stockAfter([kept], [{ product: A, hand: 1_000, held: 0 }]).stock).toEqual([
      { ...kept, hand: 6_000 },
    ]);
    expect(stockAfter([kept], [{ product: A, hand: 0, held: 1_000 }]).stock[0].holds).toEqual(
      kept.holds,
    );
  });

  it('held-for#1: a record of before the holds were kept has none to lower: the part an order takes off it is not a hold', () => {
    const before = [{ id: A, hand: 0, held: 3_000 }];
    const after = stockAfter(before, [hold(O1, 'DH-1', -3_000)]).stock;
    expect(after).toEqual([{ id: A, hand: 0, held: 0 }]);
  });

  it('held-for#1: the folding of a press gives each order its hold, with its number', () => {
    const { stock } = foldGoods(
      [],
      [
        {
          kind: 'order',
          id: O1,
          from: 'free',
          to: 'held',
          items: [{ item: A, hand: 0, held: 3_000 }],
        },
      ],
      [{ kind: 'order', record: { id: O1, state: 'confirmed', number: 'DH-1' } }],
      { by, at: 1, day: '2026-12-16' },
      () => 'X'.padStart(26, '0'),
    );
    expect(stock[0].holds).toEqual([{ id: O1, number: 'DH-1', held: 3_000 }]);
  });

  it('held-for#1: a viewer who may open orders reads each order newest first, and one who may not reads the figures alone', () => {
    const holds = [
      { id: O1, number: 'DH-1', held: 3_000 },
      { id: O2, number: 'DH-2', held: 1_000 },
    ];
    expect(holdsOfProduct(holds, true)).toEqual([holds[1], holds[0]]);
    expect(holdsOfProduct(holds, false)).toEqual([{ held: 1_000 }, { held: 3_000 }]);
    expect(holdsOfProduct(undefined, true)).toEqual([]);
  });
});

describe('A product’s changes', () => {
  it('goods-in: a receipt is found by its act’s id, which ends the change’s own, and no other cause is', () => {
    const counted = move(1_000, []);
    const received: StockMove = { ...counted, cause: { kind: 'received' } };
    const act = received.id.slice(-26);
    expect(receivedBy([received], act)).toBe(received);
    expect(receivedBy([counted], act)).toBeUndefined();
    expect(receivedBy([received], B)).toBeUndefined();
  });

  it('own-stock#15: are the items that name it, each with its change’s cause, person and time, the one that landed last first', () => {
    const early = move(1_000, [
      { product: A, hand: 10_000, held: 0, handNow: 10_000, heldNow: 0 },
      { product: B, hand: 1_000, held: 0, handNow: 1_000, heldNow: 0 },
    ]);
    // a press tried again lands after one pressed later: it stands first whatever its own time says
    const landed = move(3_000, [{ product: A, hand: -1_000, held: 0, handNow: 9_000, heldNow: 0 }]);
    const last = move(2_000, [{ product: A, hand: 500, held: 0, handNow: 9_500, heldNow: 0 }]);
    const lines = movesOfProduct([early, landed, last], A, true);
    expect(lines.map(({ at, hand }) => [at, hand])).toEqual([
      [2_000, 500],
      [3_000, -1_000],
      [1_000, 10_000],
    ]);
    expect(lines[2]).toEqual({
      id: early.id,
      cause: { kind: 'count' },
      by,
      at: 1_000,
      from: null,
      to: null,
      hand: 10_000,
      held: 0,
      handNow: 10_000,
      heldNow: 0,
    });
    expect(movesOfProduct([early], B, true)).toHaveLength(1);
    expect(movesOfProduct([early], '01CCCCCCCCCCCCCCCCCCCCCCCC', true)).toEqual([]);
  });

  it('own-stock#2: name an order only to one who sees orders, else only that an order moved the figures', () => {
    const order = newFiledId('orders', '2026-12-16', A);
    const held = move(5, [{ product: A, hand: 0, held: 1_000, handNow: 0, heldNow: 1_000 }], {
      cause: { kind: 'order', id: order, number: 'DH-00042' },
    });
    const count = move(6, [{ product: A, hand: 5, held: 0, handNow: 5, heldNow: 1_000 }]);
    const seen = movesOfProduct([held, count], A, true);
    const hidden = movesOfProduct([held, count], A, false);
    expect(seen.map(({ cause }) => cause)).toEqual([
      { kind: 'count' },
      { kind: 'order', id: order, number: 'DH-00042' },
    ]);
    expect(hidden.map(({ cause }) => cause)).toEqual([{ kind: 'count' }, { kind: 'order' }]);
    expect(JSON.stringify(hidden)).not.toContain('DH-00042');
    expect(JSON.stringify(hidden)).not.toContain(order);
    expect(hidden[1]).toMatchObject({ held: 1_000, by, at: 5, from: null });
    // a customer's return is named the same way
    const back = move(7, [{ product: A, hand: 1_000, held: 0, handNow: 6_000, heldNow: 1_000 }], {
      cause: { kind: 'return', id: order, number: 'DH-00042' },
    });
    expect(stockCauseSchema.safeParse({ kind: 'return', id: order, number: 'DH-1' }).success).toBe(
      true,
    );
    expect(stockCauseSchema.safeParse({ kind: 'return' }).success).toBe(false);
    expect(movesOfProduct([back], A, true)[0].cause).toEqual({
      kind: 'return',
      id: order,
      number: 'DH-00042',
    });
    expect(movesOfProduct([back], A, false)[0].cause).toEqual({ kind: 'return' });
    expect(
      stockReplySchema.safeParse({
        id: A,
        kept: true,
        version: '',
        hand: 0,
        held: 0,
        moves: hidden,
        holds: [],
      }).success,
    ).toBe(true);
  });
});

describe('The folding of the goods a press moved', () => {
  const order = newFiledId('orders', '2026-12-16', A);
  const stamp = { by, at: 7, day: '2026-12-16' };

  it('own-stock#4: gives the figures after every change in turn and files one change a record, naming its order, the person and the time', () => {
    let made = 0;
    const { stock, moves } = foldGoods(
      [{ id: A, hand: 10_000, held: 0 }],
      [
        {
          kind: 'order',
          id: order,
          from: 'free',
          to: 'held',
          items: [{ item: A, hand: 0, held: 3_000 }],
        },
        {
          kind: 'order',
          id: order,
          from: 'held',
          to: 'out',
          items: [
            { item: A, hand: -3_000, held: -3_000 },
            { item: B, hand: 0, held: 1_000 },
          ],
        },
      ],
      [{ kind: 'order', record: { id: order, state: 'confirmed', number: 'DH-00001' } }],
      stamp,
      () => `${(made += 1)}`.padStart(26, '0'),
    );
    expect(stock).toEqual([
      { id: A, hand: 7_000, held: 0 },
      { id: B, hand: 0, held: 1_000, holds: [{ id: order, number: 'DH-00001', held: 1_000 }] },
    ]);
    expect(moves.map(({ cause, by: who, at, from, to }) => ({ cause, who, at, from, to }))).toEqual(
      [
        {
          cause: { kind: 'order', id: order, number: 'DH-00001' },
          who: by,
          at: 7,
          from: 'free',
          to: 'held',
        },
        {
          cause: { kind: 'order', id: order, number: 'DH-00001' },
          who: by,
          at: 7,
          from: 'held',
          to: 'out',
        },
      ],
    );
    expect(moves[0].items).toEqual([
      { product: A, hand: 0, held: 3_000, handNow: 10_000, heldNow: 3_000 },
    ]);
    expect(moves[1].items.map(({ handNow, heldNow }) => [handNow, heldNow])).toEqual([
      [7_000, 0],
      [0, 1_000],
    ]);
    expect(moves[0].id).not.toBe(moves[1].id);
  });
});

describe('The records and what a page sends and reads', () => {
  const order = newFiledId('orders', '2026-12-16', A);
  const written = move(5, [{ product: A, hand: -3_000, held: 0, handNow: 7_000, heldNow: 0 }], {
    cause: { kind: 'order', id: order, number: 'DH-00001' },
    from: 'held',
    to: 'out',
  });

  it('own-stock#1: read a figure that is whole, within the most, in the strict shape', () => {
    expect(stockSchema.safeParse({ id: A, hand: -5, held: 0 }).success).toBe(true);
    expect(stockSchema.safeParse({ id: A, hand: 0.5, held: 0 }).success).toBe(false);
    expect(stockSchema.safeParse({ id: A, hand: STOCK_MAX + 1, held: 0 }).success).toBe(false);
    expect(stockSchema.safeParse({ id: A, hand: 0, held: 0, more: 1 }).success).toBe(false);
  });

  it('own-stock#1: read a change by its filed id, its cause of an order or a count, and an item at least', () => {
    expect(stockMoveSchema.safeParse(written).success).toBe(true);
    expect(stockMoveSchema.safeParse(move(1, written.items)).success).toBe(true);
    expect(stockMoveSchema.safeParse({ ...written, items: [] }).success).toBe(false);
    expect(stockMoveSchema.safeParse({ ...written, id: order }).success).toBe(false);
    expect(
      stockMoveSchema.safeParse({ ...written, cause: { kind: 'order', id: A, number: 'x' } })
        .success,
    ).toBe(false);
    expect(stockMoveSchema.safeParse({ ...written, cause: { kind: 'other' } }).success).toBe(false);
  });

  it('own-stock#1: read the two lists as they are stored, a record of the first form as it is and a stamped one by its form', () => {
    const stock = { id: A, hand: 1, held: 0 };
    const list = storedStockSchema.parse({ records: [{ v: B, record: stock }] });
    expect(list.records[0].record).toEqual(stock);
    expect(stamped(STOCK_KIND, stock)).toEqual({
      ...stock,
      schemaVersion: STOCK_KIND.forms[0].version,
    });
    const stampedStock = { ...stock, schemaVersion: STOCK_KIND.forms[0].version };
    expect(
      storedStockSchema.parse({ records: [{ v: B, record: stampedStock }] }).records[0].record,
    ).toEqual(stampedStock);
    const moves = storedStockMovesSchema.parse({
      records: [{ v: B, record: stamped(STOCK_MOVE_KIND, written) }],
    });
    expect(moves.records[0].record.schemaVersion).toBe(STOCK_MOVE_KIND.forms[0].version);
  });

  it('goods-in: reads goods received as a whole figure above 0 over a version, and a receipt as a cause with nothing else', () => {
    expect(receiveRequestSchema.safeParse({ received: 1, version: '' }).success).toBe(true);
    expect(receiveRequestSchema.safeParse({ received: STOCK_MAX, version: A }).success).toBe(true);
    expect(receiveRequestSchema.safeParse({ received: 0, version: '' }).success).toBe(false);
    expect(receiveRequestSchema.safeParse({ received: 1.5, version: '' }).success).toBe(false);
    expect(receiveRequestSchema.safeParse({ received: STOCK_MAX + 1, version: '' }).success).toBe(
      false,
    );
    expect(receiveRequestSchema.safeParse({ received: 1, version: '', x: 1 }).success).toBe(false);
    // the act's own id is a ulid, and a page from before it sends none
    expect(receiveRequestSchema.safeParse({ id: A, received: 1, version: '' }).success).toBe(true);
    expect(receiveRequestSchema.safeParse({ id: 'x', received: 1, version: '' }).success).toBe(
      false,
    );
    expect(stockCauseSchema.safeParse({ kind: 'received' }).success).toBe(true);
    expect(stockCauseSchema.safeParse({ kind: 'received', x: 1 }).success).toBe(false);
  });

  it('own-stock#13: read a count as a whole figure from 0 over a version, and a reply with its figures and lines', () => {
    expect(countRequestSchema.safeParse({ counted: 0, version: '' }).success).toBe(true);
    expect(countRequestSchema.safeParse({ counted: -1, version: '' }).success).toBe(false);
    expect(countRequestSchema.safeParse({ counted: 1.5, version: '' }).success).toBe(false);
    expect(countRequestSchema.safeParse({ counted: 1, version: '', x: 1 }).success).toBe(false);
    expect(
      stockReplySchema.safeParse({
        id: A,
        kept: true,
        version: '',
        hand: 0,
        held: 0,
        moves: movesOfProduct([written], A, true),
        holds: [{ held: 1_000 }],
      }).success,
    ).toBe(true);
  });
});

describe('the days of changes one read asks for', () => {
  it('are no more than one call of tags takes, so that the days are asked in one call', () => {
    expect(STOCK_DAYS).toBeLessThanOrEqual(TAGS_PER_CALL);
  });
});

describe('stockKept', () => {
  it('is the company’s switch and the product’s own tick, both', () => {
    expect(stockKept(true, { stocked: true })).toBe(true);
    expect(stockKept(true, { stocked: false })).toBe(false);
    expect(stockKept(false, { stocked: true })).toBe(false);
    expect(stockKept(false, { stocked: false })).toBe(false);
  });
});
