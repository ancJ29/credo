import {
  type ActivityEntry,
  type Line,
  orderActsOf,
  orderRoutes,
  savedOrderSchema,
  storedStockSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, logTo, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';
import { tenantStorage } from '../records/records';
import { STOCK_LIST } from '../records/stock';
import { change } from '../records/whole';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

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
const STOCKED: Line = { ...LINE, stock: { hold: 'confirmed', out: 'delivered' } };

/** A company that counts its goods, and an order of 10 cement and 2 sand standing at the counting step. */
async function countingTenant(line: Line = LINE, logged: ActivityEntry[] = []) {
  const w = await ordersTenant(cs, { activity: logTo(logged) });
  await putPart(w.t.client, w.t.id, 'line', line);
  const asking = { storage: tenantStorage(w.t.client, w.t.id), log: { info: () => undefined } };
  await change(asking, STOCK_LIST, () => ({
    put: [{ id: w.ids.cement, hand: 20_000, held: 0 }],
    answer: null,
  }));
  const held = async () => {
    const stored = await w.t.client.getRecord(w.t.keys.stock);
    const { records } = storedStockSchema.parse(stored!.data);
    return records.find(({ record }) => record.id === w.ids.cement)!.record.held / 1000;
  };
  const read = async (id: string) => await w.read(DAY, id);
  type Call = typeof w.office.call;
  const move = (id: string, version: string, status: string) =>
    w.office.call.send('POST', orderRoutes.status(id), { version, status });
  const count = (id: string, version: string, short: object[], call: Call = w.office.call) =>
    call.send('POST', orderRoutes.count(id), { version, short });
  const answer = (id: string, version: string, choice: string, call: Call = w.office.call) =>
    call.send('POST', orderRoutes.short(id), { version, answer: choice });
  /** A confirmed order at the counting step. */
  const found = async (over: object = {}) => {
    const draft = await w.made(over);
    const id = draft.record.id;
    const confirmed = await w.office.call.send('POST', orderRoutes.confirm(id), {
      version: draft.v,
    });
    const moved = await move(id, w.orderDoc(confirmed).v, 'found');
    return { id, v: w.orderDoc(moved).v };
  };
  const cement = (quantity: number) => ({ productId: w.ids.cement, quantity });
  const sand = (quantity: number) => ({ productId: w.ids.sand, quantity });
  return { w, held, read, move, count, answer, found, cement, sand, logged };
}

const saved = (reply: { statusCode: number; json: () => unknown }) => {
  expect(reply.statusCode).toBe(200);
  return savedOrderSchema.parse(reply.json());
};

describe('An order’s goods counted', () => {
  it('a give never carries more than was counted, sent with lines or with none', async () => {
    const s = await countingTenant();
    const order = await s.found();
    const counted = saved(await s.count(order.id, order.v, [s.cement(3)]));
    expect(counted.record).toMatchObject({ status: 'short', count: { short: [s.cement(3)] } });
    const answered = saved(await s.answer(order.id, counted.v, 'part'));
    expect(answered.record).toMatchObject({ status: 'counted', count: { answer: 'part' } });
    const send = (over: object) =>
      s.w.office.call.send(
        'POST',
        orderRoutes.send(order.id),
        s.w.sendBody({ v: answered.v, record: { day: DAY } }, s.w.driverOne, over),
      );
    expect((await send({ lines: [s.cement(8), s.sand(2)] })).statusCode).toBe(400);
    const sent = saved(await send({}));
    expect(sent.record.request!.part).toEqual([s.cement(7), s.sand(2)]);
    expect(sent.request!.record.lines.map(({ quantity }) => quantity)).toEqual([7, 2]);
  });

  it('goes outside with nothing short alone: refused while giving what is there, taken without the rest', async () => {
    const s = await countingTenant();
    const out = (id: string, version: string, outside: object) =>
      s.w.office.call.send('POST', orderRoutes.outside(id), { version, outside });
    for (const outside of [{ how: 'counter' }, { how: 'carrier', carrier: 'Xe' }]) {
      const order = await s.found();
      const counted = saved(await s.count(order.id, order.v, [s.cement(3)]));
      const part = saved(await s.answer(order.id, counted.v, 'part'));
      expect((await out(order.id, part.v, outside)).statusCode).toBe(409);
      expect((await s.read(order.id)).v).toBe(part.v);
      const lowered = saved(await s.answer(order.id, part.v, 'drop'));
      expect(saved(await out(order.id, lowered.v, outside)).record.outside).toEqual(outside);
    }
  });

  it('without the rest lowers the lines, the total and what is set aside, a line gone whole too', async () => {
    const s = await countingTenant(STOCKED);
    const order = await s.found();
    expect(await s.held()).toBe(10);
    const counted = saved(await s.count(order.id, order.v, [s.cement(3), s.sand(2)]));
    const lowered = saved(await s.answer(order.id, counted.v, 'drop'));
    expect(lowered.record.lines).toEqual([
      expect.objectContaining({ productId: s.w.ids.cement, quantity: 7, amount: 665_000 }),
    ]);
    expect(lowered.record.total).toBe(665_000);
    expect(lowered.record.status).toBe('counted');
    expect(lowered.record.givenUp).toMatchObject([
      { productId: s.w.ids.cement, quantity: 3 },
      { productId: s.w.ids.sand, quantity: 2 },
    ]);
    for (const gone of lowered.record.givenUp!) expect(gone).not.toHaveProperty('price');
    expect(await s.held()).toBe(7);
    // the answer whose reply was lost is answered as it stands
    expect(saved(await s.answer(order.id, counted.v, 'drop')).v).toBe(lowered.v);
    expect((await s.answer(order.id, counted.v, 'part')).statusCode).toBe(409);
  });

  it('a count over an older version: the same is answered, another is a conflict, and two at once write one', async () => {
    const s = await countingTenant();
    const order = await s.found();
    const first = saved(await s.count(order.id, order.v, [s.cement(1)]));
    expect(saved(await s.count(order.id, order.v, [s.cement(1)])).v).toBe(first.v);
    expect((await s.count(order.id, order.v, [s.cement(2)])).statusCode).toBe(409);
    expect((await s.read(order.id)).record.count!.short).toEqual([s.cement(1)]);
    const other = await s.found();
    const both = await Promise.all(
      [1, 2].map((missing) => s.count(other.id, other.v, [s.cement(missing)])),
    );
    expect(both.map(({ statusCode }) => statusCode).sort()).toEqual([200, 409]);
    // a shortage of more than is left, or of a product the order lacks, is no shortage
    const third = await s.found();
    expect((await s.count(third.id, third.v, [s.cement(11)])).statusCode).toBe(400);
    expect(
      (await s.count(third.id, third.v, [{ productId: s.w.ids.fee, quantity: 1 }])).statusCode,
    ).toBe(400);
  });

  it('the moves by hand the count takes the place of are refused, and allowed for an order with no products', async () => {
    const s = await countingTenant();
    const order = await s.found();
    for (const status of ['counted', 'short']) {
      const refused = await s.move(order.id, order.v, status);
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ details: 'flow:count-first' });
    }
    const counted = saved(await s.count(order.id, order.v, [s.cement(1)]));
    for (const status of ['counted', 'found']) {
      expect((await s.move(order.id, counted.v, status)).statusCode).toBe(409);
    }
    // all there goes on, and back at the counting step by hand the count is gone
    const whole = await s.found();
    const done = saved(await s.count(whole.id, whole.v, []));
    expect(done.record).toMatchObject({ status: 'counted', count: { short: [] } });
    const back = saved(await s.move(whole.id, done.v, 'found'));
    expect(back.record.status).toBe('found');
    expect(back.record).not.toHaveProperty('count');
    const bare = await s.found();
    await s.w.alterOrder(bare.id, { lines: [], total: undefined });
    const empty = await s.read(bare.id);
    expect((await s.count(bare.id, empty.v, [])).statusCode).toBe(409);
    expect((await s.move(bare.id, empty.v, 'short')).statusCode).toBe(200);
  });

  it('is counted by who may move the steps, and answered only by who may also edit orders', async () => {
    const s = await countingTenant();
    const shelf = await s.w.t.staff('SHELF', {
      own: { 'orders.canView': true, 'products.canView': true },
    });
    const named = { departments: [], people: [shelf.employee.id], without: [] };
    await putPart(s.w.t.client, s.w.t.id, 'presses', {
      'order/counted': named,
      'order/short': named,
    });
    const order = await s.found();
    const counted = saved(await s.count(order.id, order.v, [s.cement(1)], shelf.call));
    expect((await s.answer(order.id, counted.v, 'part', shelf.call)).statusCode).toBe(403);
    expect((await s.answer(order.id, counted.v, 'part', s.w.viewer.call)).statusCode).toBe(403);
    const other = await s.found();
    expect((await s.count(other.id, other.v, [], s.w.viewer.call)).statusCode).toBe(403);
  });

  it('is counted anew after a correction of the goods, and stands after one of the note', async () => {
    const s = await countingTenant();
    const order = await s.found();
    const counted = saved(await s.count(order.id, order.v, [s.cement(3), s.sand(1)]));
    const dropped = saved(await s.answer(order.id, counted.v, 'drop'));
    const again = saved(await s.move(order.id, dropped.v, 'found'));
    const recounted = saved(await s.count(order.id, again.v, [s.cement(1)]));
    const correct = (version: string, cement: number, note?: string) =>
      s.w.office.call.send('PUT', orderRoutes.correct(order.id), {
        version,
        lines: [s.cement(cement), s.sand(1)],
        ...(note === undefined ? {} : { note }),
      });
    const noted = saved(await correct(recounted.v, 7, 'Gọi trước'));
    expect(noted.record.count!.short).toEqual([s.cement(1)]);
    expect(noted.record.givenUp).toHaveLength(2);
    const changed = saved(await correct(noted.v, 5));
    expect(changed.record).not.toHaveProperty('count');
    expect(changed.record).not.toHaveProperty('givenUp');
  });

  it('is refused where nothing is counted or nothing is short, and waiting where the line sends the rest nowhere', async () => {
    const { rest: _rest, ...noRest } = LINE;
    const s = await countingTenant(noRest);
    const order = await s.found();
    expect((await s.answer(order.id, order.v, 'part')).statusCode).toBe(409);
    const counted = saved(await s.count(order.id, order.v, [s.cement(1)]));
    expect((await s.answer(order.id, counted.v, 'wait')).statusCode).toBe(409);
    const { count: _count, ...uncounting } = LINE;
    await putPart(s.w.t.client, s.w.t.id, 'line', uncounting);
    expect((await s.count(order.id, counted.v, [])).statusCode).toBe(409);
    expect((await s.answer(order.id, counted.v, 'part')).statusCode).toBe(409);
  });

  it('is told in the history as the step it came to and the answer, with no rule’s line', async () => {
    const s = await countingTenant();
    const order = await s.found();
    const counted = saved(await s.count(order.id, order.v, [s.cement(1)]));
    saved(await s.answer(order.id, counted.v, 'wait'));
    const read = orderActsOf(
      s.logged.map((entry, at) => ({
        ...entry,
        id: `e${at}`,
        targetId: entry.targetId ?? null,
        createdAt: new Date(Date.parse(`${DAY}T00:00:00Z`) + at * 1000).toISOString(),
      })),
    ).filter(({ action }) => action === 'order.count' || action === 'order.short');
    expect(read).toEqual([
      expect.objectContaining({ action: 'order.short', answer: 'wait' }),
      expect.objectContaining({ action: 'order.count', status: 'short' }),
    ]);
    for (const line of read) expect(line).not.toHaveProperty('ruled');
    expect((await s.read(order.id)).record.status).toBe('awaited');
  });
});
