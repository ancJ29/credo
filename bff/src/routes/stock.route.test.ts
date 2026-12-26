import {
  type ActivityEntry,
  type CStorageClient,
  newFiledId,
  type Product,
  productRoutes,
  RECORD_DELETED,
  ROUTES,
  startingConfig,
  STOCK_NOT_KEPT,
  type StockReply,
  stockReplySchema,
  storedStockMovesSchema,
  storedStockSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { docIn } from '../../tests/lists';
import { DAY, logTo, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';
import { tenantStorage } from '../records/records';
import { STOCK_LIST, stockMovesOf } from '../records/stock';
import { change } from '../records/whole';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** The day the test clock starts on (`tests/tenant.ts`). */
const TODAY = '2026-10-28';

async function stockTenant(wrap?: (client: CStorageClient) => CStorageClient) {
  const logged: ActivityEntry[] = [];
  const w = await ordersTenant(cs, { activity: logTo(logged), ...(wrap ? { wrap } : {}) });
  const read = async (id: string, call = w.office.call) => call.get(productRoutes.stock(id));
  const reply = async (id: string, call = w.office.call) => {
    const got = await read(id, call);
    expect(got.statusCode).toBe(200);
    return stockReplySchema.parse(got.json());
  };
  const count = (id: string, counted: number, version: string, call = w.office.call) =>
    call.send('POST', productRoutes.count(id), { counted, version });
  const receive = (
    id: string,
    received: number,
    version: string,
    call = w.office.call,
    act?: string,
  ) => call.send('POST', productRoutes.received(id), { id: act, received, version });
  const counted = async (id: string, number: number, version: string) => {
    const got = await count(id, number, version);
    expect(got.statusCode).toBe(200);
    return stockReplySchema.parse(got.json());
  };
  /** A figure put straight into the stock list, as an order's press leaves it. */
  const put = (id: string, hand: number, held: number) =>
    change(
      { storage: tenantStorage(w.t.client, w.t.id), log: { info: () => undefined } },
      STOCK_LIST,
      () => ({ put: [{ id, hand, held }], answer: null }),
    );
  const stored = async () => {
    const held = await w.t.client.getRecord(w.t.keys.stock);
    return held ? storedStockSchema.parse(held.data).records : [];
  };
  const storedMoves = async (day = TODAY) => {
    const held = await w.t.client.getRecord(w.t.keys.stockMoves(day));
    return held ? storedStockMovesSchema.parse(held.data).records.map(({ record }) => record) : [];
  };
  /** The counts that stood: a refused one is entered too, with no change. */
  const counts = () =>
    logged.filter((one) => one.action === 'product.count' && one.memo.outcome === 'saved');
  /** The goods received that stood. */
  const receipts = () =>
    logged.filter((one) => one.action === 'product.receive' && one.memo.outcome === 'saved');
  return {
    w,
    logged,
    read,
    reply,
    count,
    counted,
    receive,
    put,
    stored,
    storedMoves,
    counts,
    receipts,
  };
}

describe('A count of a product’s stock', () => {
  it('own-stock#13: the first count sets the warehouse’s figure from nothing and leaves one line that names the count, the person and the time, and the entry of the log', async () => {
    const s = await stockTenant();
    const { cement } = s.w.ids;
    const none = await s.reply(cement);
    expect(none).toMatchObject({
      id: cement,
      kept: true,
      version: '',
      hand: 0,
      held: 0,
      moves: [],
    });

    const done = await s.counted(cement, 10_000, none.version);

    expect(done).toMatchObject({ hand: 10_000, held: 0, kept: true });
    expect(done.version).not.toBe('');
    expect(done.moves).toEqual([
      {
        id: expect.stringMatching(/^S20261028/) as string,
        cause: { kind: 'count' },
        by: { id: s.w.office.employee.id, code: 'OFFICE', name: s.w.office.employee.name },
        at: Date.UTC(2026, 9, 28, 9, 0, 0),
        from: null,
        to: null,
        hand: 10_000,
        held: 0,
        handNow: 10_000,
        heldNow: 0,
      },
    ]);
    expect(await s.reply(cement)).toEqual(done);
    expect((await s.stored()).map(({ record }) => record)).toEqual([
      expect.objectContaining({ id: cement, hand: 10_000, held: 0 }),
    ]);
    expect(await s.storedMoves()).toHaveLength(1);
    expect(s.counts()).toHaveLength(1);
    expect(s.counts()[0]).toMatchObject({
      targetId: cement,
      memo: {
        outcome: 'saved',
        before: { code: 'VT-1', hand: 0, held: 0 },
        after: { code: 'VT-1', hand: 10_000, held: 0 },
      },
    });
    // another product is untouched
    expect(await s.reply(s.w.ids.sand)).toMatchObject({ hand: 0, held: 0, moves: [] });
  });

  it('own-stock#13: the same number counted again is a count too, with its line of no difference', async () => {
    const s = await stockTenant();
    const { cement } = s.w.ids;
    const first = await s.counted(cement, 10_000, '');
    const again = await s.counted(cement, 10_000, first.version);
    expect(again.version).not.toBe(first.version);
    expect(again.moves.map(({ hand, handNow }) => [hand, handNow])).toEqual([
      [0, 10_000],
      [10_000, 10_000],
    ]);
    expect(await s.storedMoves()).toHaveLength(2);
    expect(s.counts()).toHaveLength(2);
  });

  it('own-stock#13: a count over a figure that moved is a 409 that carries the new figure, and writes nothing', async () => {
    const s = await stockTenant();
    const { cement } = s.w.ids;
    const first = await s.counted(cement, 10_000, '');
    const other = await s.counted(cement, 7_000, first.version);

    const late = await s.count(cement, 12_000, first.version);

    expect(late.statusCode).toBe(409);
    expect(late.json<{ current: unknown }>().current).toEqual({
      id: cement,
      kept: true,
      version: other.version,
      hand: 7_000,
      held: 0,
    });
    expect(await s.reply(cement)).toEqual(other);
    expect(await s.storedMoves()).toHaveLength(2);
    expect(s.counts()).toHaveLength(2);
    // over a record that is none yet, as the page read it, the first count lost the same way
    const sand = await s.counted(s.w.ids.sand, 5_000, '');
    expect((await s.count(s.w.ids.sand, 6_000, '')).statusCode).toBe(409);
    expect(await s.reply(s.w.ids.sand)).toEqual(sand);
  });

  it('own-stock#13: a count pressed again after its answer was lost is answered as it stands, with no second line and no second entry', async () => {
    const s = await stockTenant();
    const { cement } = s.w.ids;
    const first = await s.counted(cement, 10_000, '');
    // the first answer was lost: the page sends the count again over the version it read
    const again = await s.count(cement, 10_000, '');
    expect(again.statusCode).toBe(200);
    expect(stockReplySchema.parse(again.json())).toEqual(first);
    expect(await s.storedMoves()).toHaveLength(1);
    expect(s.counts()).toHaveLength(1);
  });

  it('own-stock#13: a count leaves what is held as it is, and the root counts with no person’s record', async () => {
    const s = await stockTenant();
    const { cement } = s.w.ids;
    await s.put(cement, 10_000, 3_000);
    const read = await s.reply(cement);
    expect(read).toMatchObject({ hand: 10_000, held: 3_000 });

    const done = stockReplySchema.parse(
      (
        await s.count(cement, 12_000, read.version, {
          ...s.w.t.rootCall,
        })
      ).json(),
    );

    expect(done).toMatchObject({ hand: 12_000, held: 3_000 });
    expect(done.moves[0]).toMatchObject({
      by: { id: null, code: null },
      hand: 2_000,
      held: 0,
      handNow: 12_000,
      heldNow: 3_000,
    });
  });

  it('own-stock#13: is refused for one who may not count (403), who may see the figures and who may not, a body that is no count, and a product whose stock is not kept', async () => {
    const s = await stockTenant();
    const { cement, fee } = s.w.ids;
    expect((await s.count(cement, 1_000, '', s.w.viewer.call)).statusCode).toBe(403);
    expect((await s.read(cement, s.w.viewer.call)).statusCode).toBe(200);
    expect((await s.read(cement, s.w.someone.call)).statusCode).toBe(403);
    expect((await s.count(cement, 1_000, '', s.w.someone.call)).statusCode).toBe(403);
    for (const body of [
      { counted: -1, version: '' },
      { counted: 1.5, version: '' },
      { counted: 10 ** 13, version: '' },
      { counted: 1_000 },
      { counted: 1_000, version: '', other: 1 },
    ]) {
      const bad = await s.w.office.call.send('POST', productRoutes.count(cement), body);
      expect(bad.statusCode, JSON.stringify(body)).toBe(400);
    }
    const unkept = await s.count(fee, 1_000, '');
    expect(unkept.statusCode).toBe(400);
    expect(unkept.json<{ details: string }>().details).toBe(STOCK_NOT_KEPT);
    expect(await s.stored()).toEqual([]);
    expect(await s.storedMoves()).toEqual([]);
    expect(s.counts()).toEqual([]);
  });

  it('own-stock#13: a person whose staff record goes between their sign-in and the count counts nothing: a 401, no figure and no line written', async () => {
    let reads = 0;
    let keyOfStaff = '';
    let taken: (() => Promise<void>) | null = null;
    const s = await stockTenant((client) => ({
      ...client,
      async tags(names) {
        if (names.includes(keyOfStaff) && ++reads >= 2 && taken) {
          const go = taken;
          taken = null;
          await go();
        }
        return await client.tags(names);
      },
    }));
    keyOfStaff = s.w.t.keys.employees;
    taken = async () => {
      await s.w.t.client.removeRecord(keyOfStaff);
    };
    reads = 0;

    const reply = await s.count(s.w.ids.cement, 1_000, '');

    expect(reply.statusCode).toBe(401);
    expect(await s.stored()).toEqual([]);
    expect(await s.storedMoves()).toEqual([]);
  });

  it('own-stock#13: a product that is gone, or an id that is none, is a 404, and a count of it writes nothing', async () => {
    const s = await stockTenant();
    const { cement } = s.w.ids;
    const { v: version } = await docIn(s.w.t.rootCall, 'products', cement);
    expect(
      (await s.w.t.rootCall.send('DELETE', `${ROUTES.products}/${cement}`, { version })).statusCode,
    ).toBe(200);

    const gone = await s.count(cement, 1_000, '');
    expect(gone.statusCode).toBe(404);
    expect(gone.json<{ details: string }>().details).toBe(RECORD_DELETED);
    expect((await s.read(cement)).statusCode).toBe(404);
    expect((await s.read('nope')).statusCode).toBe(404);
    expect((await s.count('nope', 1_000, '')).statusCode).toBe(404);
    expect(await s.stored()).toEqual([]);
  });
});

describe('Who reads an order in a product’s changes', () => {
  it('own-stock#2: a viewer with products and no orders reads that an order moved the figures, with no number and no id, in the page and in the count’s answer; one who may open orders reads both', async () => {
    const s = await stockTenant();
    const { cement } = s.w.ids;
    const order = newFiledId('orders', TODAY, '01ARYZ6S41TSV4RRFFQ69G5FAV');
    const asking = {
      storage: tenantStorage(s.w.t.client, s.w.t.id),
      log: { info: () => undefined },
    };
    await change(asking, STOCK_LIST, () => ({
      put: [
        {
          id: cement,
          hand: 10_000,
          held: 3_000,
          holds: [{ id: order, number: 'DH-00042', held: 3_000 }],
        },
      ],
      answer: null,
    }));
    await change(asking, stockMovesOf(TODAY), () => ({
      put: [
        {
          id: newFiledId('stockMoves', TODAY, '01ARYZ6S41TSV4RRFFQ69G5FAW'),
          cause: { kind: 'order' as const, id: order, number: 'DH-00042' },
          by: { id: s.w.office.employee.id, code: 'OFFICE', name: s.w.office.employee.name },
          at: Date.UTC(2026, 9, 28, 8, 0, 0),
          from: 'free',
          to: 'held',
          items: [{ product: cement, hand: 0, held: 3_000, handNow: 10_000, heldNow: 3_000 }],
        },
      ],
      answer: null,
    }));
    const stockman = await s.w.t.staff('STOCKMAN', {
      department: { 'products.canView': true, 'products.canEdit': true },
    });
    const text = (reply: { statusCode: number; body: string }) => {
      expect(reply.statusCode).toBe(200);
      return reply.body;
    };

    const read = text(await s.read(cement, stockman.call));
    expect(read).not.toContain('DH-00042');
    expect(read).not.toContain(order);
    const lines = stockReplySchema.parse(JSON.parse(read)).moves;
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      cause: { kind: 'order' },
      held: 3_000,
      by: { code: 'OFFICE' },
    });

    expect(stockReplySchema.parse(JSON.parse(read)).holds).toEqual([{ held: 3_000 }]);
    const figures = stockReplySchema.parse(JSON.parse(read));
    const counted = text(await s.count(cement, 12_000, figures.version, stockman.call));
    expect(counted).not.toContain('DH-00042');
    expect(counted).not.toContain(order);
    expect(stockReplySchema.parse(JSON.parse(counted)).moves).toHaveLength(2);
    expect(stockReplySchema.parse(JSON.parse(counted)).holds).toEqual([{ held: 3_000 }]);

    const seen = await s.reply(cement);
    expect(seen.holds).toEqual([{ id: order, number: 'DH-00042', held: 3_000 }]);
    expect(seen.moves.map(({ cause }) => cause)).toContainEqual({
      kind: 'order',
      id: order,
      number: 'DH-00042',
    });
  });
});

describe('A product deleted, or its tick taken off, while goods are held', () => {
  it('own-stock#14: the tick off hides nothing the server keeps: the figures stay, a count is refused, and ticked again the figures are right', async () => {
    const s = await stockTenant();
    const { cement } = s.w.ids;
    const first = await s.counted(cement, 10_000, '');
    await s.put(cement, 10_000, 3_000);
    const doc = await docIn(s.w.t.rootCall, 'products', cement);
    const product = doc.record as unknown as Product;
    const tick = async (stocked: boolean, version: string) => {
      const saved = await s.w.t.rootCall.send('PUT', productRoutes.one(cement), {
        version,
        name: doc.record.name,
        unit: product.unit,
        price: product.price,
        stocked,
        extra: {},
      });
      expect(saved.statusCode).toBe(200);
      return saved.json<{ v: string }>().v;
    };

    const off = await tick(false, doc.v);
    const hidden = await s.reply(cement);
    expect(hidden).toMatchObject({ kept: false, hand: 10_000, held: 3_000 });
    expect((await s.count(cement, 1_000, hidden.version)).statusCode).toBe(400);

    await tick(true, off);
    const back = await s.reply(cement);
    expect(back).toMatchObject({ kept: true, hand: 10_000, held: 3_000 });
    expect(back.moves).toEqual(first.moves);
  });

  it('own-stock#14: a product deleted leaves its figures and its orders as they are, and one made anew with its code starts at nothing', async () => {
    const s = await stockTenant();
    const { cement } = s.w.ids;
    await s.counted(cement, 10_000, '');
    await s.put(cement, 10_000, 3_000);
    const sent = await s.w.confirmed(await s.w.made());
    const before = await s.w.read(DAY, sent.record.id);
    const { v: version } = await docIn(s.w.t.rootCall, 'products', cement);
    await s.w.t.rootCall.send('DELETE', `${ROUTES.products}/${cement}`, { version });

    expect((await s.read(cement)).statusCode).toBe(404);
    expect(await s.w.read(DAY, sent.record.id)).toEqual(before);
    expect((await s.stored()).map(({ record }) => record)).toEqual([
      expect.objectContaining({ id: cement, hand: 10_000, held: 3_000 }),
    ]);

    const made = await s.w.t.rootCall.send('POST', ROUTES.products, {
      code: 'VT-1',
      name: 'Xi măng',
      unit: 'bao',
      price: 95_000,
      stocked: true,
      extra: {},
    });
    expect(made.statusCode).toBe(200);
    const fresh = made.json<{ record: { id: string } }>().record.id;
    expect(fresh).not.toBe(cement);
    const none: StockReply = await s.reply(fresh);
    expect(none).toMatchObject({ hand: 0, held: 0, moves: [] });
  });
});

describe('Goods received on a product', () => {
  it('goods-in: raises what is in the warehouse by the quantity, holds untouched, with one line that names the receipt, the person and the time, and the entry of the log', async () => {
    const s = await stockTenant();
    const { cement } = s.w.ids;
    const first = await s.counted(cement, 10_000, '');
    await s.put(cement, 10_000, 3_000);
    const read = await s.reply(cement);

    const got = await s.receive(cement, 2_500, read.version);

    expect(got.statusCode).toBe(200);
    const done = stockReplySchema.parse(got.json());
    expect(done).toMatchObject({ hand: 12_500, held: 3_000, kept: true });
    expect(done.moves[0]).toEqual({
      id: expect.stringMatching(/^S20261028/) as string,
      cause: { kind: 'received' },
      by: { id: s.w.office.employee.id, code: 'OFFICE', name: s.w.office.employee.name },
      at: Date.UTC(2026, 9, 28, 9, 0, 0),
      from: null,
      to: null,
      hand: 2_500,
      held: 0,
      handNow: 12_500,
      heldNow: 3_000,
    });
    expect(done.moves).toHaveLength(first.moves.length + 1);
    expect(await s.reply(cement)).toEqual(done);
    expect(await s.storedMoves()).toHaveLength(2);
    expect(s.receipts()).toHaveLength(1);
    expect(s.receipts()[0]).toMatchObject({
      targetId: cement,
      memo: {
        outcome: 'saved',
        before: { code: 'VT-1', hand: 10_000, held: 3_000 },
        after: { code: 'VT-1', hand: 12_500, held: 3_000 },
      },
    });
  });

  it('goods-in: a receipt pressed again with its own id, over the figures read again, is answered as it stands: taken in once, one line, one entry; the id for another quantity is a 409', async () => {
    const s = await stockTenant();
    const { cement } = s.w.ids;
    const act = '01ARYZ6S41TSV4RRFFQ69G5FAV';
    const first = await s.receive(cement, 2_000, '', s.w.office.call, act);
    expect(first.statusCode).toBe(200);
    const done = stockReplySchema.parse(first.json());

    for (const version of ['', done.version]) {
      const again = await s.receive(cement, 2_000, version, s.w.office.call, act);
      expect(again.statusCode).toBe(200);
      expect(stockReplySchema.parse(again.json())).toEqual(done);
    }
    const other = await s.receive(cement, 3_000, done.version, s.w.office.call, act);
    expect(other.statusCode).toBe(409);
    expect(await s.storedMoves()).toHaveLength(1);
    expect(s.receipts()).toHaveLength(1);

    const next = await s.receive(
      cement,
      2_000,
      done.version,
      s.w.office.call,
      '01ARYZ6S41TSV4RRFFQ69G5FAW',
    );
    expect(stockReplySchema.parse(next.json()).hand).toBe(4_000);
  });

  it('goods-in: a receipt over a figure that moved is a 409 that carries the new figure, and writes nothing', async () => {
    const s = await stockTenant();
    const { cement } = s.w.ids;
    const first = await s.counted(cement, 10_000, '');
    await s.counted(cement, 11_000, first.version);

    const late = await s.receive(cement, 1_000, first.version);

    expect(late.statusCode).toBe(409);
    expect(late.json<{ current: { hand: number } }>().current).toMatchObject({ hand: 11_000 });
    expect(await s.storedMoves()).toHaveLength(2);
    expect(s.receipts()).toEqual([]);
  });

  it('goods-in: is refused for one who may not edit products (403), a body that is no receipt (400), a product whose stock is not kept (400) and a product that is gone (404)', async () => {
    const s = await stockTenant();
    const { cement, fee } = s.w.ids;
    expect((await s.receive(cement, 1_000, '', s.w.viewer.call)).statusCode).toBe(403);
    expect((await s.receive(cement, 1_000, '', s.w.someone.call)).statusCode).toBe(403);
    for (const body of [
      { received: 0, version: '' },
      { received: -1, version: '' },
      { received: 1.5, version: '' },
      { received: 10 ** 13, version: '' },
      { received: 1_000 },
      { received: 1_000, version: '', other: 1 },
    ]) {
      const bad = await s.w.office.call.send('POST', productRoutes.received(cement), body);
      expect(bad.statusCode, JSON.stringify(body)).toBe(400);
    }
    const unkept = await s.receive(fee, 1_000, '');
    expect(unkept.statusCode).toBe(400);
    expect(unkept.json<{ details: string }>().details).toBe(STOCK_NOT_KEPT);
    expect((await s.receive('nope', 1_000, '')).statusCode).toBe(404);
    expect(await s.stored()).toEqual([]);
    expect(await s.storedMoves()).toEqual([]);
    expect(s.receipts()).toEqual([]);
  });
});

describe('A company that keeps no stock', () => {
  /** The company's switch as its root saved it. */
  const switchTo = (s: Awaited<ReturnType<typeof stockTenant>>, stock: boolean) =>
    putPart(s.w.t.client, s.w.t.id, 'config', { ...startingConfig('Acme'), stock });

  it('stock-switch#1: refuses a count and goods taken in, 400 stock-not-kept, writes nothing, answers not kept, and gives the figures back as left when it is on again', async () => {
    const s = await stockTenant();
    const { cement } = s.w.ids;
    const first = await s.counted(cement, 10_000, '');

    await switchTo(s, false);

    const count = await s.count(cement, 1_000, first.version);
    expect(count.statusCode).toBe(400);
    expect(count.json<{ details: string }>().details).toBe(STOCK_NOT_KEPT);
    const received = await s.receive(cement, 1_000, first.version);
    expect(received.statusCode).toBe(400);
    expect(received.json<{ details: string }>().details).toBe(STOCK_NOT_KEPT);
    expect(await s.reply(cement)).toMatchObject({ kept: false, hand: 10_000, held: 0 });
    expect(await s.storedMoves()).toHaveLength(1);
    expect(s.counts()).toHaveLength(1);
    expect(s.receipts()).toEqual([]);

    await switchTo(s, true);

    expect(await s.reply(cement)).toEqual(first);
    const again = await s.counted(cement, 12_000, first.version);
    expect(again).toMatchObject({ kept: true, hand: 12_000 });
  });

  it('stock-switch#1: a company that chose nothing keeps stock as before', async () => {
    const s = await stockTenant();
    await putPart(s.w.t.client, s.w.t.id, 'config', startingConfig('Acme'));
    expect(await s.reply(s.w.ids.cement)).toMatchObject({ kept: true });
  });
});
