import {
  type ActivityEntry,
  newFiledId,
  orderRoutes,
  savedOrderSchema,
  addDays,
  type OrderDoc,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, logTo, OFFICE_RIGHTS, ordersTenant } from '../../tests/orders';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** A tenant, and a cashier: the office's rights and the one to record payments. */
async function cashTenant(logged: ActivityEntry[] = []) {
  const w = await ordersTenant(cs, { activity: logTo(logged) });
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

  it('is refused by its reason: 409 to a draft or a cancelled order, 400 to more than is left, a day ahead or a week back, and to a body that is no payment', async () => {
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
