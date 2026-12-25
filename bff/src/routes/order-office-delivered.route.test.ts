import {
  type ActivityEntry,
  addDays,
  closeRequestFor,
  DAY_CLOSED,
  DEFAULT_FLOW,
  deliveryRoutes,
  driverDay,
  type FlowConfig,
  orderRoutes,
  reconciliationRoutes,
  savedOrderSchema,
  deliveryDocSchema,
} from '@credo/shared';
import { demoKindOf } from '@credo/shared/demo-kinds';
import { z } from 'zod';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newVersion } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, deliverWithPhoto, logTo, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** A tenant (with the flow set, where one is given, and the office named at the note's "delivered" unless `unnamed`),
 * a driver, and the presses of the office's "Đã giao". */
async function officeTenant({
  flow,
  unnamed = false,
  logged = [],
}: { flow?: unknown; unnamed?: boolean; logged?: ActivityEntry[] } = {}) {
  const w = await ordersTenant(cs, { activity: logTo(logged) });
  const driver = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
  if (flow !== undefined) await putPart(w.t.client, w.t.id, 'flow', flow);
  if (!unnamed) {
    await putPart(w.t.client, w.t.id, 'presses', {
      'request/delivered': { departments: [], people: [w.office.employee.id], without: [] },
    });
  }
  /** An order given to the driver for a day: the order as the page reads it, and its note. */
  const sentFor = async (day = DAY) => {
    const order = await w.confirmed(await w.made(), driver, { day });
    return { order, note: await w.requestDoc(order.record.request!.id) };
  };
  const press = (
    doc: { v: string; record: { id: string } },
    call: { send: typeof w.office.call.send } = w.office.call,
  ) => call.send('POST', orderRoutes.delivered(doc.record.id), { version: doc.v });
  return { w, driver, sentFor, press };
}

describe('A waiting delivery note marked delivered by the office', () => {
  it('delivers the note and finishes the order, one audit entry, the note saying who marked it', async () => {
    const logged: ActivityEntry[] = [];
    const { w, sentFor, press } = await officeTenant({ logged });
    const { order, note } = await sentFor();

    const reply = await press(order);

    expect(reply.statusCode).toBe(200);
    const doc = savedOrderSchema.parse(reply.json());
    expect(doc.record).toMatchObject({ state: 'fulfilled' });
    const moved = deliveryDocSchema
      .extend({ copy: z.unknown() })
      .parse(reply.json<{ request: unknown }>().request);
    expect(moved.record).toMatchObject({
      id: note.record.id,
      state: 'delivered',
      markedBy: { id: w.office.employee.id, name: w.office.employee.name },
    });
    expect(moved.record.deliveredAt).toEqual(expect.any(Number));
    expect(await w.storedOrder(order.record.id)).toEqual(doc.record);
    expect((await w.requestDoc(note.record.id)).record).toEqual(moved.record);
    const entries = logged.filter(({ action }) => action === 'order.delivered');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ targetId: order.record.id, memo: { outcome: 'saved' } });
  });

  it('is pressed again after a lost answer and is answered as it stands, with no second entry', async () => {
    const logged: ActivityEntry[] = [];
    const { w, sentFor, press } = await officeTenant({ logged });
    const { order } = await sentFor();
    const first = savedOrderSchema.parse((await press(order)).json());

    const again = await press(order);

    expect(again.statusCode).toBe(200);
    expect(savedOrderSchema.parse(again.json()).record).toEqual(first.record);
    expect(await w.storedOrder(order.record.id)).toEqual(first.record);
    expect(logged.filter(({ action }) => action === 'order.delivered')).toHaveLength(1);
  });

  it('sends an order given in a part back to where it was given from, the part delivered as a note is (the note’s own step does not matter) the order back to where it was given from', async () => {
    const { w, driver, press } = await officeTenant();
    const draft = await w.made();
    const sent = await w.office.call.send(
      'POST',
      orderRoutes.confirm(draft.record.id),
      w.sendBody(draft, driver, { lines: [{ productId: w.ids.cement, quantity: 6 }] }),
    );
    const order = w.orderDoc(sent);
    expect(order.record.request?.part).toBeDefined();

    const reply = await press(order);

    expect(reply.statusCode).toBe(200);
    expect(await w.storedOrder(draft.record.id)).toMatchObject({
      state: 'confirmed',
      request: null,
    });
    const stored = await w.storedOrder(draft.record.id);
    expect(stored.delivered).toEqual([expect.objectContaining({ id: order.record.request!.id })]);
  });

  it('names the account’s owner with no person by a null id and a name', async () => {
    const { w, sentFor, press } = await officeTenant();
    const { order, note } = await sentFor();

    const reply = await press(order, w.t.rootCall);

    expect(reply.statusCode).toBe(200);
    const { record } = await w.requestDoc(note.record.id);
    expect(record.markedBy).toEqual({ id: null, name: expect.any(String) as string });
  });

  it('is refused with a 403 and nothing written where no list names who of the office may, the owner too, while the driver’s own press is as before', async () => {
    const logged: ActivityEntry[] = [];
    // the switch an older version saved is read and dropped: it names nobody
    const flow = {
      ...DEFAULT_FLOW,
      kinds: {
        ...DEFAULT_FLOW.kinds,
        order: { ...DEFAULT_FLOW.kinds.order, officeDelivered: true },
      },
    };
    const { w, driver, sentFor, press } = await officeTenant({ flow, unnamed: true, logged });
    const { order, note } = await sentFor();

    const reply = await press(order);

    expect(reply.statusCode).toBe(403);
    expect((await press(order, w.t.rootCall)).statusCode).toBe(403);
    expect(await w.storedOrder(order.record.id)).toMatchObject({ state: 'confirmed' });
    expect((await w.requestDoc(note.record.id)).record.state).toBe('waiting');
    expect(
      logged.filter(({ action, memo }) => action === 'order.delivered' && memo.outcome === 'saved'),
    ).toEqual([]);
    expect((await deliverWithPhoto(driver.call, note.record.id, note.v)).statusCode).toBe(200);
    const done = await w.requestDoc(note.record.id);
    expect(done.record).toMatchObject({ state: 'delivered' });
    expect(done.record).not.toHaveProperty('markedBy');
  });

  it('is refused with a 403 to a person who may not edit orders', async () => {
    const { w, sentFor, press } = await officeTenant();
    const { order, note } = await sentFor();

    const reply = await press(order, w.viewer.call);

    expect(reply.statusCode).toBe(403);
    expect((await w.requestDoc(note.record.id)).record.state).toBe('waiting');
  });

  it('answers 409 to an order with no waiting note (a draft, a confirmed order never given, one delivered by its driver) and to a moved version', async () => {
    const { w, driver, sentFor, press } = await officeTenant();
    const draft = await w.made();
    const { order, note } = await sentFor();
    expect((await deliverWithPhoto(driver.call, note.record.id, note.v)).statusCode).toBe(200);
    const next = await sentFor();

    // the order its driver finished still names its note: pressed over its own version it is no waiting note's
    const finished = (await w.ordersOn(DAY)).records.find(
      ({ record }) => record.id === order.record.id,
    )!;
    expect(finished.record).toMatchObject({ state: 'fulfilled' });

    const replies = await Promise.all([
      press(draft),
      press(order),
      press(finished),
      press({ ...next.order, v: newVersion() }),
    ]);

    expect(replies.map((reply) => reply.statusCode)).toEqual([409, 409, 409, 409]);
    expect((await w.requestDoc(next.note.record.id)).record.state).toBe('waiting');
  });

  it('is refused with a 400 on a day closed for its driver', async () => {
    const { w, driver, sentFor, press } = await officeTenant();
    const later = addDays(DAY, 1);
    const first = await sentFor(later);
    expect(
      (await deliverWithPhoto(driver.call, first.note.record.id, first.note.v)).statusCode,
    ).toBe(200);
    const day = driverDay(
      (await w.dueOn(later)).map((one) => one.record),
      driver.employee.id,
    );
    const closing = await w.office.call.send(
      'POST',
      reconciliationRoutes.close(later, driver.employee.id),
      closeRequestFor(day, day.toCollect),
    );
    expect(closing.statusCode).toBe(200);
    // a closed day for DAY too, written as the close of the later one is, since a send to a closed day is refused
    const closed = (await w.closedOn(later)).records[0];
    const { order } = await sentFor(DAY);
    const key = w.t.keys.closedDays(DAY);
    await w.t.client.putRecord(
      key,
      { records: [{ ...closed, record: { ...closed.record, day: DAY } }] },
      null,
    );

    const reply = await press(order);

    expect(reply.statusCode).toBe(400);
    expect(JSON.stringify(reply.json())).toContain(DAY_CLOSED);
    expect((await w.storedOrder(order.record.id)).state).toBe('confirmed');
  });

  it('is accepted under the cloth shop’s steps from who is named: the note at "Đang giao" is delivered and the order, given, is finished', async () => {
    const cloth = demoKindOf('cloth')!.flow!.config;
    const { w, driver, press } = await officeTenant({ flow: cloth });
    const draft = await w.made();
    const alone = await w.office.call.send('POST', orderRoutes.confirm(draft.record.id), {
      version: draft.v,
    });
    expect(alone.statusCode).toBe(200);
    const prepared = await w.office.call.send('POST', orderRoutes.status(draft.record.id), {
      version: w.orderDoc(alone).v,
      status: 'prepared',
    });
    const ready = w.orderDoc(prepared);
    const given = await w.office.call.send(
      'POST',
      orderRoutes.send(draft.record.id),
      w.sendBody(ready, driver),
    );
    const order = w.orderDoc(given);
    expect(await w.storedOrder(draft.record.id)).toMatchObject({ status: 'on-the-way' });
    const note = await w.requestDoc(order.record.request!.id);
    const started = await w.office.call.send('POST', deliveryRoutes.status(note.record.id), {
      version: note.v,
      status: 'picked-up',
    });
    expect(started.statusCode).toBe(200);

    const reply = await press(order);

    expect(reply.statusCode).toBe(200);
    expect(await w.storedOrder(draft.record.id)).toMatchObject({ state: 'fulfilled' });
    expect((await w.requestDoc(note.record.id)).record).toMatchObject({ state: 'delivered' });
  });
});
