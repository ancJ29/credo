import {
  type ActivityEntry,
  deliveryRoutes,
  newFiledId,
  orderRoutes,
  savedOrderSchema,
  storedDeliveriesSchema,
  type OrderDoc,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId, newVersion } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, logTo, ordersTenant } from '../../tests/orders';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Tenant = Awaited<ReturnType<typeof ordersTenant>>;

/** A tenant, and the press that marks an order urgent (or takes the mark off) over a version. */
async function urgentTenant(logged: ActivityEntry[] = []) {
  const w = await ordersTenant(cs, { activity: logTo(logged) });
  const mark = (doc: { v: string; record: { id: string } }, urgent = true, call = w.office.call) =>
    call.send('POST', orderRoutes.urgent(doc.record.id), { version: doc.v, urgent });
  return { w, mark };
}

/** The order as the day's list holds it, with its version. */
const heldOf = (w: Tenant, id: string) => w.read(DAY, id);

/** The copy of the order the delivery that waits on it holds. */
const copyUrgent = async (w: Tenant, id: string) => (await w.requestDoc(id)).record.order.urgent;

describe('An order marked urgent', () => {
  it('is marked on a confirmed order and on its waiting delivery in one write, then taken off again, with one audit entry each time', async () => {
    const logged: ActivityEntry[] = [];
    const { w, mark } = await urgentTenant(logged);
    const sent = await w.confirmed(await w.made());
    const requestId = sent.record.request!.id;

    const on = await mark(sent);

    expect(on.statusCode).toBe(200);
    const doc = savedOrderSchema.parse(on.json());
    expect(doc.record).toMatchObject({ id: sent.record.id, state: 'confirmed', urgent: true });
    expect(doc.v).not.toBe(sent.v);
    expect(await w.storedOrder(sent.record.id)).toEqual(doc.record);
    expect(await copyUrgent(w, requestId)).toBe(true);
    expect(on.json<{ request: { record: { id: string } } }>().request).toMatchObject({
      record: { id: requestId },
    });

    const off = await mark(doc, false);

    expect(off.statusCode).toBe(200);
    expect(await w.storedOrder(sent.record.id)).not.toHaveProperty('urgent');
    expect(await copyUrgent(w, requestId)).toBeUndefined();
    const entries = logged.filter(({ action }) => action === 'order.urgent');
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ targetId: sent.record.id, memo: { outcome: 'saved' } });
  });

  it('is marked on a draft too, which has no delivery: the answer names none, and nothing else moves', async () => {
    const { w, mark } = await urgentTenant();
    const draft = await w.made();

    const reply = await mark(draft);

    expect(reply.statusCode).toBe(200);
    const body = reply.json<{ record: { state: string; urgent?: true }; request: unknown }>();
    expect(body.record).toMatchObject({ state: 'draft', urgent: true });
    expect(body.request).toBeNull();
    expect(await w.storedOrder(draft.record.id)).toMatchObject({
      state: 'draft',
      lines: draft.record.lines,
    });
  });

  it('is set on a new order that is saved urgent, and left off one that is not', async () => {
    const { w } = await urgentTenant();

    const urgent = await w.made({ urgent: true });
    const plain = await w.made();

    expect(urgent.record).toMatchObject({ state: 'draft', urgent: true });
    expect(await w.storedOrder(urgent.record.id)).toMatchObject({ urgent: true });
    expect(await w.storedOrder(plain.record.id)).not.toHaveProperty('urgent');
  });

  it('answers a press again over the version it read as the order stands, with no second change of the delivery', async () => {
    const { w, mark } = await urgentTenant();
    const sent = await w.confirmed(await w.made());
    const first = await mark(sent);
    expect(first.statusCode).toBe(200);
    const stored = await w.storedOrder(sent.record.id);
    const request = await w.requestDoc(sent.record.request!.id);

    const again = await mark(sent);

    expect(again.statusCode).toBe(200);
    expect(savedOrderSchema.parse(again.json()).record).toEqual(stored);
    expect(await w.storedOrder(sent.record.id)).toEqual(stored);
    expect(await w.requestDoc(sent.record.request!.id)).toEqual(request);
    expect(again.json<{ request: unknown }>().request).toBeNull();
  });

  it('answers 409 with the order as it is now to a version that moved while it is not as asked, and moves nothing', async () => {
    const { w, mark } = await urgentTenant();
    const sent = await w.confirmed(await w.made());

    const stale = await mark({ ...sent, v: newVersion() });

    expect(stale.statusCode).toBe(409);
    expect(stale.json<{ current: OrderDoc }>().current.record).toEqual(
      await w.storedOrder(sent.record.id),
    );
    expect(await w.storedOrder(sent.record.id)).not.toHaveProperty('urgent');
    expect(await copyUrgent(w, sent.record.request!.id)).toBeUndefined();
  });

  it('keeps the copy of a delivery that is no longer waiting, and the one a day list no longer holds', async () => {
    const { w, mark } = await urgentTenant();
    const cancelledDelivery = await w.confirmed(await w.made());
    const day = await w.office.call.send(
      'POST',
      deliveryRoutes.cancel(cancelledDelivery.record.request!.id),
      { version: (await w.requestDoc(cancelledDelivery.record.request!.id)).v },
    );
    expect(day.statusCode).toBe(200);
    const lost = await w.confirmed(await w.made());
    const key = w.t.keys.deliveries(DAY);
    const held = (await w.t.client.getRecord(key))!;
    const list = storedDeliveriesSchema.parse(held.data);
    await w.t.client.putRecord(
      key,
      {
        ...list,
        records: list.records.filter(({ record }) => record.id !== lost.record.request!.id),
      },
      held.tag,
    );

    const replies = await Promise.all(
      [cancelledDelivery, lost].map(async ({ record }) => mark(await heldOf(w, record.id))),
    );

    expect(replies.map((reply) => reply.statusCode)).toEqual([200, 200]);
    expect(await w.storedOrder(cancelledDelivery.record.id)).toMatchObject({ urgent: true });
    expect(await w.storedOrder(lost.record.id)).toMatchObject({ urgent: true });
    expect((await w.requestDoc(cancelledDelivery.record.request!.id)).record.state).toBe(
      'cancelled',
    );
    expect(await copyUrgent(w, cancelledDelivery.record.request!.id)).toBeUndefined();
  });

  it('answers 409 to an order that is fulfilled, cancelled or delivered, at its own version or an old one, and moves nothing', async () => {
    const { w, mark } = await urgentTenant();
    const sent = await w.confirmed(await w.made());
    await w.alterOrder(sent.record.id, { state: 'fulfilled' });
    const cancelled = await w.cancelled(await w.made());

    const replies = await Promise.all([
      heldOf(w, sent.record.id).then((doc) => mark(doc)),
      mark({ ...sent, v: newVersion() }),
      heldOf(w, cancelled.record.id).then((doc) => mark(doc)),
      mark({ ...cancelled, v: newVersion() }),
    ]);

    expect(replies.map((reply) => reply.statusCode)).toEqual([409, 409, 409, 409]);
    expect(await w.storedOrder(sent.record.id)).not.toHaveProperty('urgent');
    expect(await w.storedOrder(cancelled.record.id)).not.toHaveProperty('urgent');
  });

  it('is for whoever may edit orders: 401 unsigned, 403 to a person who may only see them and to one with no right, 404 to an order that is not there, 400 to a body with no version or a mark that is not true or false', async () => {
    const { w } = await urgentTenant();
    const draft = await w.made();
    const url = orderRoutes.urgent(draft.record.id);
    const body = { version: draft.v, urgent: true };

    const unsigned = await w.t.app.inject({ method: 'POST', url, payload: body });
    const refused = await Promise.all(
      [w.viewer, w.someone].map((one) => one.call.send('POST', url, body)),
    );
    const unknown = await w.office.call.send(
      'POST',
      orderRoutes.urgent(newFiledId('orders', DAY, newId())),
      body,
    );
    const bad = await Promise.all([
      w.office.call.send('POST', url, { urgent: true }),
      w.office.call.send('POST', url, { version: draft.v }),
      w.office.call.send('POST', url, { ...body, urgent: 'yes' }),
      w.office.call.send('POST', url, { ...body, extra: true }),
    ]);

    expect(unsigned.statusCode).toBe(401);
    expect(refused.map((reply) => reply.statusCode)).toEqual([403, 403]);
    expect(unknown.statusCode).toBe(404);
    expect(bad.map((reply) => reply.statusCode)).toEqual([400, 400, 400, 400]);
    expect(await w.storedOrder(draft.record.id)).not.toHaveProperty('urgent');
  });
});
