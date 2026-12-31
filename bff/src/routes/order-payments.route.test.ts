import {
  type ActivityEntry,
  type CStorageClient,
  CStorageError,
  deliveryRoutes,
  newFiledId,
  orderRoutes,
  reconciliationRoutes,
  savedOrderSchema,
  addDays,
  type OrderDoc,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, deliverWithPhoto, logTo, OFFICE_RIGHTS, ordersTenant } from '../../tests/orders';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** A tenant, and a cashier: the office's rights and the one to record payments. */
async function cashTenant(logged: ActivityEntry[] = [], today?: () => number) {
  const w = await ordersTenant(cs, {
    activity: logTo(logged),
    ...(today === undefined ? {} : { today }),
  });
  const cashier = await w.t.staff('CASHIER', {
    department: { ...OFFICE_RIGHTS, 'payments.canEdit': true },
  });
  const pay = (
    doc: { record: { id: string } },
    over: object = {},
    call: typeof cashier.call = cashier.call,
  ) =>
    call.send('POST', orderRoutes.payments(doc.record.id), {
      id: newId(),
      amount: 500_000,
      day: DAY,
      method: 'transfer',
      ...over,
    });
  return { w, cashier, pay };
}

describe('A payment recorded against an order', () => {
  it('is kept on a confirmed order with who recorded it, one audit entry each, and counts toward what is paid', async () => {
    const logged: ActivityEntry[] = [];
    const { w, cashier, pay } = await cashTenant(logged);
    const sent = await w.confirmed(await w.made());

    const first = await pay(sent, { note: 'đợt 1' });

    expect(first.statusCode).toBe(200);
    const doc = savedOrderSchema.parse(first.json());
    expect(doc.record.payments).toHaveLength(1);
    expect(doc.record.payments?.[0]).toMatchObject({
      amount: 500_000,
      method: 'transfer',
      note: 'đợt 1',
      by: { code: 'CASHIER' },
    });
    expect(doc.request).toBeNull();
    expect(await w.storedOrder(sent.record.id)).toEqual(doc.record);
    const entries = logged.filter(({ action }) => action === 'order.payment');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ targetId: sent.record.id, memo: { outcome: 'saved' } });
    // a second payment up to the total
    const left = sent.record.total! - 500_000;
    const second = await pay(sent, { amount: left });
    expect(second.statusCode).toBe(200);
    expect(
      (await w.storedOrder(sent.record.id)).payments?.reduce((sum, one) => sum + one.amount, 0),
    ).toBe(sent.record.total);
    expect(cashier).toBeDefined();
  });

  it('answers a press again with the same id as it stands and writes nothing twice', async () => {
    const { w, pay } = await cashTenant();
    const sent = await w.confirmed(await w.made());
    const id = newId();

    const first = await pay(sent, { id });
    const again = await pay(sent, { id });

    expect(first.statusCode).toBe(200);
    expect(again.statusCode).toBe(200);
    expect((await w.storedOrder(sent.record.id)).payments).toHaveLength(1);
    expect(savedOrderSchema.parse(again.json()).record.payments).toHaveLength(1);
  });

  it('is refused by its reason: 409 to a draft or a cancelled order, 400 to more than is left, more than a day ahead or a week back, and to a body that is no payment', async () => {
    const { w, pay } = await cashTenant();
    const draft = await w.made();
    const cancelled = await w.cancelled(await w.made());
    const sent = await w.confirmed(await w.made());
    const ahead = addDays(DAY, 2);
    const behind = addDays(DAY, -9);

    expect((await pay(draft)).statusCode).toBe(409);
    expect((await pay(cancelled)).statusCode).toBe(409);
    const over = await pay(sent, { amount: sent.record.total! + 1 });
    expect(over.statusCode).toBe(400);
    expect(over.json<{ details: string }>().details).toBe('payment-over');
    expect((await pay(sent, { day: ahead })).statusCode).toBe(400);
    expect((await pay(sent, { day: behind })).statusCode).toBe(400);
    expect((await pay(sent, { amount: 0 })).statusCode).toBe(400);
    expect((await pay(sent, { method: 'card' })).statusCode).toBe(400);
    expect((await pay(sent, { day: DAY, extra: 1 })).statusCode).toBe(400);
    expect((await w.storedOrder(sent.record.id)).payments).toBeUndefined();
  });

  it('takes a payment dated today in Vietnam while the server’s date is still the day before, and none two days ahead of it', async () => {
    // 06:30 in Vietnam on the 29th, 23:30 UTC on the 28th
    const { w, pay } = await cashTenant([], () => Date.parse(`${DAY}T23:30:00Z`));
    const sent = await w.confirmed(await w.made());

    expect((await pay(sent, { day: addDays(DAY, 1) })).statusCode).toBe(200);
    const ahead = await pay(sent, { day: addDays(DAY, 2) });

    expect(ahead.statusCode).toBe(400);
    expect(ahead.json<{ details: string }>().details).toBe('payment-day-ahead');
    expect((await w.storedOrder(sent.record.id)).payments).toHaveLength(1);
  });

  it('is taken to the limit of payments an order keeps, then refused', async () => {
    const { w, pay } = await cashTenant();
    const sent = await w.confirmed(await w.made());
    const full = Array.from({ length: 40 }, () => ({
      id: newId(),
      amount: 1,
      day: DAY,
      method: 'cash',
      by: { id: null, code: null, name: 'root' },
      at: 1,
    }));
    await w.alterOrder(sent.record.id, { payments: full });

    const refused = await pay(sent);

    expect(refused.statusCode).toBe(400);
    expect(refused.json<{ details: string }>().details).toBe('payment-too-many');
  });

  it('is for whoever holds the payment right and the root: 401 unsigned, 403 to the office without it and to a viewer, 404 to an order that is not there', async () => {
    const { w, pay } = await cashTenant();
    const sent = await w.confirmed(await w.made());
    const url = orderRoutes.payments(sent.record.id);
    const body = { id: newId(), amount: 5, day: DAY, method: 'cash' };

    const unsigned = await w.t.app.inject({ method: 'POST', url, payload: body });
    const refused = await Promise.all(
      [w.office, w.viewer, w.someone].map((one) => pay(sent, {}, one.call)),
    );
    const unknown = await pay({ record: { id: newFiledId('orders', DAY, newId()) } });
    const root = await pay(sent, {}, w.t.rootCall);

    expect(unsigned.statusCode).toBe(401);
    expect(refused.map((reply) => reply.statusCode)).toEqual([403, 403, 403]);
    expect(unknown.statusCode).toBe(404);
    expect(root.statusCode).toBe(200);
    expect(savedOrderSchema.parse(root.json()).record.payments?.[0]?.by).toMatchObject({
      id: null,
      code: null,
    });
  });
});

describe('A payment cancelled', () => {
  const paid = async (logged: ActivityEntry[] = []) => {
    const t = await cashTenant(logged);
    const sent = await t.w.confirmed(await t.w.made());
    const done = savedOrderSchema.parse((await t.pay(sent)).json());
    const [one] = done.record.payments!;
    const cancel = (id = one.id, body: object = { reason: 'nhập nhầm' }, call = t.cashier.call) =>
      call.send('POST', orderRoutes.paymentCancel(sent.record.id, id), body);
    return { ...t, sent, one: one, cancel };
  };

  it('stays on the order, struck with who cancelled it and why, and counts no more, with one audit entry', async () => {
    const logged: ActivityEntry[] = [];
    const { w, sent, one, cancel } = await paid(logged);

    const reply = await cancel();

    expect(reply.statusCode).toBe(200);
    const doc = savedOrderSchema.parse(reply.json()) as { record: OrderDoc['record'] };
    expect(doc.record.payments?.[0]).toMatchObject({
      id: one.id,
      cancelled: { reason: 'nhập nhầm', by: { code: 'CASHIER' } },
    });
    expect(await w.storedOrder(sent.record.id)).toEqual(doc.record);
    expect(logged.filter(({ action }) => action === 'order.paymentCancel')).toHaveLength(1);
  });

  it('is answered as it stands when pressed again, and leaves out a reason that is not given', async () => {
    const { w, sent, one, cancel } = await paid();
    const first = await cancel(one.id, {});
    const stored = await w.storedOrder(sent.record.id);

    const again = await cancel(one.id, { reason: 'khác' });

    expect(first.statusCode).toBe(200);
    expect(stored.payments?.[0]?.cancelled).not.toHaveProperty('reason');
    expect(again.statusCode).toBe(200);
    expect(await w.storedOrder(sent.record.id)).toEqual(stored);
  });

  it('is a 404 for a payment the order does not hold, a 400 for a reason that is blank, a 403 without the right', async () => {
    const { w, cashier, sent, one, cancel } = await paid();

    expect((await cancel(newId())).statusCode).toBe(404);
    const bare = await w.confirmed(await w.made());
    expect(
      (await cashier.call.send('POST', orderRoutes.paymentCancel(bare.record.id, newId()), {}))
        .statusCode,
    ).toBe(404);
    expect((await cancel(one.id, { reason: '  ' })).statusCode).toBe(400);
    expect((await cancel(one.id, {}, w.office.call)).statusCode).toBe(403);
    expect((await w.storedOrder(sent.record.id)).payments?.[0]).not.toHaveProperty('cancelled');
  });
});

/** A client whose writes a plan fails or whose first write of a key has another act land just before it. */
function flaky() {
  const plan: {
    on?: (key: string) => 'throw' | null;
    beforePut?: (key: string) => Promise<void>;
  } = {};
  const wrap = (client: CStorageClient): CStorageClient => ({
    ...client,
    async putRecords(writes) {
      for (const { key } of writes) await plan.beforePut?.(key);
      if (writes.some(({ key }) => plan.on?.(key) === 'throw')) {
        throw new CStorageError(503, 'down');
      }
      return await client.putRecords(writes);
    },
  });
  return { plan, wrap };
}

/** A client where another act lands between the two reads of a write: after its delivery list is read and before its
 * order is. Only reads made side by side are those two. */
function between() {
  const plan: { orders?: string; deliveries?: string; other?: () => Promise<unknown> } = {};
  const beside: Promise<unknown>[] = [];
  const wrap = (client: CStorageClient): CStorageClient => ({
    ...client,
    async getRecord(key) {
      if (plan.other && key === plan.orders) {
        beside.length = 0;
        await Promise.resolve();
        const { other } = plan;
        if (beside.length > 0) {
          plan.other = undefined;
          await Promise.all(beside);
          await other();
        }
        return await client.getRecord(key);
      }
      const read = client.getRecord(key);
      if (plan.other && key === plan.deliveries) beside.push(read);
      return await read;
    },
  });
  return { plan, wrap };
}

/** A cashier's tenant with two drivers who sign in, and what an order given in parts takes: 10 cement, 2 sand,
 * 950.000 and 640.000. */
async function driven(options: Parameters<typeof ordersTenant>[1] = {}) {
  const w = await ordersTenant(cs, options);
  const cashier = await w.t.staff('CASHIER', {
    department: { ...OFFICE_RIGHTS, 'payments.canEdit': true },
  });
  const tung = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
  const nam = await w.t.staff('DRV-T', { department: { 'deliveries.canDeliver': true } });
  const pay = (id: string, amount: number, paymentId = newId()) =>
    cashier.call.send('POST', orderRoutes.payments(id), {
      id: paymentId,
      amount,
      day: DAY,
      method: 'transfer',
    });
  const unpay = (id: string, paymentId: string) =>
    cashier.call.send('POST', orderRoutes.paymentCancel(id, paymentId), {});
  const note = async (id: string) => (await w.requestDoc(id)).record;
  const deliver = async (id: string, driver = tung) => {
    const held = await w.requestDoc(id, driver.call);
    expect((await deliverWithPhoto(driver.call, id, held.v)).statusCode).toBe(200);
  };
  /** A confirmed order with no delivery yet. */
  const unsent = async () => {
    const draft = await w.made();
    return w.orderDoc(
      await w.office.call.send('POST', orderRoutes.confirm(draft.record.id), { version: draft.v }),
    );
  };
  /** The order given to a driver, the lines asked or the whole rest. */
  const give = async (id: string, driver = tung, over: object = {}) => {
    const { v } = await w.read(DAY, id);
    return w.orderDoc(
      await w.office.call.send(
        'POST',
        orderRoutes.send(id),
        w.sendBody({ v, record: { day: DAY } }, driver, over),
      ),
    ).record.request!.id;
  };
  const cementOnly = { lines: [{ productId: w.ids.cement, quantity: 10 }] };
  return { w, cashier, tung, nam, pay, unpay, note, deliver, unsent, give, cementOnly };
}

describe('What a payment leaves a driver to collect', () => {
  it('lowers a later give by what was taken before it, and none where nothing was taken', async () => {
    const d = await driven();
    const plain = await d.unsent();
    const nothing = await d.note(await d.give(plain.record.id));
    expect(nothing).not.toHaveProperty('collect');

    const order = await d.unsent();
    expect((await d.pay(order.record.id, 590_000)).statusCode).toBe(200);
    const id = await d.give(order.record.id);

    expect(await d.note(id)).toMatchObject({ total: 1_590_000, collect: 1_000_000 });
  });

  it('lowers the waiting note in the payment’s own write, to nothing when paid whole, and a cancel brings it back', async () => {
    const d = await driven();
    const order = await d.unsent();
    const id = await d.give(order.record.id);
    const before = await d.w.requestDoc(id);
    const first = newId();

    await d.pay(order.record.id, 590_000, first);
    expect(await d.note(id)).toMatchObject({ collect: 1_000_000 });
    expect((await d.w.requestDoc(id)).v).not.toBe(before.v);
    // pressed again: nothing more moves
    const held = await d.w.requestDoc(id);
    expect((await d.pay(order.record.id, 590_000, first)).statusCode).toBe(200);
    expect((await d.w.requestDoc(id)).v).toBe(held.v);

    const second = newId();
    await d.pay(order.record.id, 1_000_000, second);
    expect(await d.note(id)).toMatchObject({ collect: 0 });

    await d.unpay(order.record.id, second);
    expect(await d.note(id)).toMatchObject({ collect: 1_000_000 });
    await d.unpay(order.record.id, first);
    expect(await d.note(id)).not.toHaveProperty('collect');
  });

  it('lowers a delivered note that no one has closed, so the driver hands in less', async () => {
    const d = await driven();
    const order = await d.unsent();
    const id = await d.give(order.record.id);
    await d.deliver(id);

    await d.pay(order.record.id, 590_000);

    expect(await d.note(id)).toMatchObject({ state: 'delivered', collect: 1_000_000 });
  });

  it('keeps the money of a cancelled delivery for the next give, the cancelled note as it was', async () => {
    const d = await driven();
    const order = await d.unsent();
    const id = await d.give(order.record.id);
    await d.pay(order.record.id, 590_000);
    const held = await d.w.requestDoc(id);
    expect(
      (
        await d.w.office.call.send('POST', deliveryRoutes.cancel(id), {
          version: held.v,
          reason: 'đổi ý',
        })
      ).statusCode,
    ).toBe(200);

    const again = await d.give(order.record.id, d.nam);

    expect(await d.note(again)).toMatchObject({ collect: 1_000_000 });
    expect((await d.note(id)).collect).toBe(1_000_000);
  });

  it('shares over two deliveries on two days with two drivers, the goods already received first', async () => {
    const d = await driven();
    const order = await d.unsent();
    const { id } = order.record;
    const first = await d.give(id, d.tung, d.cementOnly);
    await d.pay(id, 500_000);
    expect(await d.note(first)).toMatchObject({ total: 950_000, collect: 450_000 });
    await d.deliver(first);
    const second = await d.give(id, d.nam, { day: addDays(DAY, 1) });
    expect(await d.note(second)).not.toHaveProperty('collect');

    const more = newId();
    await d.pay(id, 700_000, more);
    expect(await d.note(first)).toMatchObject({ collect: 0 });
    expect(await d.note(second)).toMatchObject({ total: 640_000, collect: 390_000 });

    // cancelled: the newest is raised first, then the one before
    await d.unpay(id, more);
    expect(await d.note(second)).not.toHaveProperty('collect');
    expect(await d.note(first)).toMatchObject({ collect: 450_000 });
  });

  it('reads the notes again where a payment was cancelled between the read of the notes and the read of the order', async () => {
    const b = between();
    const d = await driven({ wrap: b.wrap });
    const order = await d.unsent();
    const { id } = order.record;
    const note = await d.give(id);
    const first = newId();
    expect((await d.pay(id, 500_000, first)).statusCode).toBe(200);
    let cancelled: number | undefined;
    Object.assign(b.plan, {
      orders: d.w.t.keys.orders(DAY),
      deliveries: d.w.t.keys.deliveries(DAY),
      other: async () => void (cancelled = (await d.unpay(id, first)).statusCode),
    });

    const reply = await d.pay(id, 500_000);

    expect([cancelled, reply.statusCode]).toEqual([200, 200]);
    expect(await d.note(note)).toMatchObject({ total: 1_590_000, collect: 1_090_000 });
  });

  it('reads the notes again where the order was given between the read of the notes and the read of the order', async () => {
    const b = between();
    const d = await driven({ wrap: b.wrap });
    const order = await d.unsent();
    const { id } = order.record;
    const first = await d.give(id, d.tung, d.cementOnly);
    await d.deliver(first);
    const closed = await d.w.office.call.send(
      'POST',
      reconciliationRoutes.close(DAY, d.tung.employee.id),
      { delivered: [first], waiting: [], handedIn: 950_000 },
    );
    expect(closed.statusCode).toBe(200);
    let second: string | undefined;
    Object.assign(b.plan, {
      orders: d.w.t.keys.orders(DAY),
      deliveries: d.w.t.keys.deliveries(DAY),
      other: async () => void (second = await d.give(id, d.nam)),
    });

    const reply = await d.pay(id, 500_000);

    expect(reply.statusCode).toBe(200);
    expect(await d.note(second!)).toMatchObject({ total: 640_000, collect: 140_000 });
  });

  it('writes the order and its notes together or neither', async () => {
    const f = flaky();
    const d = await driven({ wrap: f.wrap });
    const order = await d.unsent();
    const id = await d.give(order.record.id);
    f.plan.on = (key) => (key === d.w.t.keys.deliveries(DAY) ? 'throw' : null);

    const reply = await d.pay(order.record.id, 590_000);
    f.plan.on = undefined;

    expect(reply.statusCode).toBe(503);
    expect(await d.note(id)).not.toHaveProperty('collect');
    expect(await d.w.storedOrder(order.record.id)).not.toHaveProperty('payments');
  });

  it('refuses with a 409 where the order was given meanwhile, to a note of a day it did not read', async () => {
    const f = flaky();
    const d = await driven({ wrap: f.wrap });
    const order = await d.unsent();
    let given: string | undefined;
    f.plan.beforePut = async (key) => {
      if (given !== undefined || key !== d.w.t.keys.orders(DAY)) return;
      given = '';
      given = await d.give(order.record.id);
    };

    const reply = await d.pay(order.record.id, 590_000);

    expect(reply.statusCode).toBe(409);
    expect(await d.note(given!)).not.toHaveProperty('collect');
    expect(await d.w.storedOrder(order.record.id)).not.toHaveProperty('payments');
  });
});

describe('An act on an order by somebody who may not see orders', () => {
  it('records and cancels their payment and answers no order, not even in a conflict', async () => {
    const { w, pay } = await cashTenant();
    const sent = await w.confirmed(await w.made());
    const { id } = sent.record;
    const till = await w.t.staff('TILL', { own: { 'payments.canEdit': true } });

    const paid = await pay(sent, {}, till.call);

    expect(paid.statusCode).toBe(200);
    expect(paid.json()).toBeNull();
    const [payment] = (await w.storedOrder(id)).payments!;
    const cancelled = await till.call.send('POST', orderRoutes.paymentCancel(id, payment.id), {});
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json()).toBeNull();
    expect((await w.storedOrder(id)).payments?.[0]).toHaveProperty('cancelled');
    const draft = await w.made();
    const refused = await pay(draft, {}, till.call);
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ current: null });
    // a refusal that holds no record stays what it was
    expect((await pay(sent, { amount: 1_000_000_000 }, till.call)).statusCode).toBe(400);
  });

  it('receives goods back and answers no order, not even in a conflict', async () => {
    const { w } = await cashTenant();
    const sent = await w.confirmed(await w.made());
    const { id } = sent.record;
    const counter = await w.t.staff('COUNT', { own: { 'products.canEdit': true } });
    const receive = (version: string) =>
      counter.call.send('POST', orderRoutes.receivedBack(id), { version });
    const nothing = await receive(sent.v);
    expect(nothing.statusCode).toBe(409);
    expect(nothing.json()).toMatchObject({ current: null });
    await w.alterOrder(id, { returning: true });
    const { v } = await w.read(DAY, id);

    const received = await receive(v);

    expect(received.statusCode).toBe(200);
    expect(received.json()).toBeNull();
    expect(await w.storedOrder(id)).not.toHaveProperty('returning');
  });
});
