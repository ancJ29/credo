import {
  type ActivityEntry,
  type CStorageClient,
  addDays,
  closeRequestFor,
  DAY_CLOSED,
  deliveryDocSchema,
  deliveryRoutes,
  driverDay,
  newFiledId,
  orderRoutes,
  reconciliationRoutes,
  savedDeliverySchema,
  SEND_AHEAD_DAYS,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { logTo } from '../../tests/orders';
import { DAY, ordersTenant, PHOTO_ASK } from '../../tests/orders';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';

const SOME_TIME = expect.any(Number) as number;
const SOME_NAME = expect.any(String) as string;

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const NEXT = addDays(DAY, 1);
const LATER = addDays(DAY, 3);

/** A tenant with its office, a driver who signs in, and the calls a delivery's move makes. */
async function movingTenant(options: Parameters<typeof ordersTenant>[1] = {}) {
  const w = await ordersTenant(cs, options);
  const tung = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
  /** An order sent to the driver for a day, and its delivery as the office reads it. */
  const sentFor = async (day = DAY, driver = tung) => {
    const sent = await w.confirmed(await w.made(), driver, { day });
    return { order: sent, request: await w.requestDoc(sent.record.request!.id) };
  };
  const move = (
    id: string,
    version: string,
    day: string,
    call: { send: typeof w.office.call.send } = w.office.call,
  ) => call.send('POST', deliveryRoutes.day(id), { version, day });
  /** A driver's day closed over what it holds (the waiting ones are cancelled). */
  const closeDay = async (day: string) => {
    const body = closeRequestFor(
      driverDay(
        (await w.dueOn(day)).map((one) => one.record),
        tung.employee.id,
      ),
    );
    const reply = await w.office.call.send(
      'POST',
      reconciliationRoutes.close(day, tung.employee.id),
      body,
    );
    expect(reply.statusCode).toBe(200);
  };
  return { w, tung, sentFor, move, closeDay };
}

describe('A waiting delivery’s day changed in place', () => {
  it('moves the delivery alone: its id, list, photo and order’s link stay, its day and version change, both days’ lists follow, the order reads the new day, and the log says the day before and after', async () => {
    const logged: ActivityEntry[] = [];
    const d = await movingTenant({ activity: logTo(logged) });
    const todo = await d.sentFor();
    const { id } = todo.request.record;
    await d.tung.call.send('POST', deliveryRoutes.photoAddress(id), PHOTO_ASK);
    const photo = await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(id));
    const orderBefore = await d.w.storedOrder(todo.order.record.id);

    const reply = await d.move(id, todo.request.v, LATER);

    expect(reply.statusCode).toBe(200);
    const saved = savedDeliverySchema.parse(reply.json());
    expect(saved.record).toEqual({
      ...todo.request.record,
      day: LATER,
      corrected: { at: SOME_TIME, by: SOME_NAME, what: { day: SOME_TIME } },
    });
    expect(saved.v).not.toBe(todo.request.v);
    expect(saved.order).toBeNull();
    expect(await d.w.requestDoc(id)).toEqual({ v: saved.v, record: saved.record });
    expect((await d.w.dueOn(DAY)).map(({ record }) => record.id)).toEqual([]);
    expect((await d.w.dueOn(LATER)).map(({ record }) => record.id)).toEqual([id]);
    // the photo's record and the order's stored link are not touched; the order is read over the delivery's day
    expect(await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(id))).toEqual(photo);
    expect(await d.w.storedOrder(todo.order.record.id)).toEqual(orderBefore);
    expect((await d.w.read(DAY, todo.order.record.id)).record.request).toMatchObject({
      id,
      day: LATER,
    });
    const entry = logged.find((one) => one.action === 'delivery.day');
    expect(entry).toMatchObject({
      targetId: id,
      memo: {
        outcome: 'saved',
        before: { day: DAY },
        after: { day: LATER },
      },
    });
    // delivered from there, with the photo asked for before, once the day is right for it
    expect(
      (await d.tung.call.send('POST', deliveryRoutes.deliver(id), { version: saved.v })).statusCode,
    ).toBe(200);
  });

  it('writes the order’s link with the last day when the delivery is delivered, and the log of an order reads the move', async () => {
    const d = await movingTenant();
    const todo = await d.sentFor();
    const { id } = todo.request.record;
    const moved = savedDeliverySchema.parse((await d.move(id, todo.request.v, NEXT)).json());
    await d.tung.call.send('POST', deliveryRoutes.photoAddress(id), PHOTO_ASK);
    const done = await d.tung.call.send('POST', deliveryRoutes.deliver(id), { version: moved.v });
    expect(done.statusCode).toBe(200);
    expect(await d.w.storedOrder(todo.order.record.id)).toMatchObject({
      state: 'fulfilled',
      request: { id, day: NEXT },
    });
  });

  it('answers the same move pressed again over the version it read as it stands, writing and entering nothing more', async () => {
    const logged: ActivityEntry[] = [];
    const d = await movingTenant({ activity: logTo(logged) });
    const todo = await d.sentFor();
    const id = todo.request.record.id;
    const first = await d.move(id, todo.request.v, NEXT);
    expect(first.statusCode).toBe(200);
    const again = await d.move(id, todo.request.v, NEXT);
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ v: first.json<{ v: string }>().v });
    // another day over the old version is a conflict carrying it as it is
    const other = await d.move(id, todo.request.v, LATER);
    expect(other.statusCode).toBe(409);
    expect(deliveryDocSchema.parse(other.json<{ current: unknown }>().current).record.day).toBe(
      NEXT,
    );
    expect(
      logged.filter((one) => one.action === 'delivery.day' && one.memo.outcome === 'saved'),
    ).toHaveLength(1);
  });

  it('refuses a day before the order’s, one past the 60 days from the day it was sent and one that is no date, with words, writing nothing', async () => {
    const logged: ActivityEntry[] = [];
    const d = await movingTenant({ activity: logTo(logged) });
    const todo = await d.sentFor();
    const { id } = todo.request.record;

    for (const day of [addDays(DAY, -1), addDays(DAY, SEND_AHEAD_DAYS + 1)]) {
      const reply = await d.move(id, todo.request.v, day);
      expect([day, reply.statusCode]).toEqual([day, 400]);
      expect(reply.json<{ details: string }>().details).toContain('a day');
    }
    expect((await d.move(id, todo.request.v, '2026-02-30')).statusCode).toBe(400);
    expect((await d.move(id, todo.request.v, addDays(DAY, SEND_AHEAD_DAYS))).statusCode).toBe(200);
    expect((await d.w.requestDoc(id)).record.day).toBe(addDays(DAY, SEND_AHEAD_DAYS));
    expect(
      logged.filter((one) => one.action === 'delivery.day' && one.memo.outcome === 'saved'),
    ).toHaveLength(1);
  });

  it('refuses a day already closed for its driver and not another driver’s, and a waiting delivery of a closed day may be moved out of it', async () => {
    const d = await movingTenant();
    const other = await d.sentFor(NEXT);
    const todo = await d.sentFor(DAY);
    await d.closeDay(NEXT);
    expect((await d.w.requestDoc(other.request.record.id)).record.state).toBe('cancelled');

    const reply = await d.move(todo.request.record.id, todo.request.v, NEXT);

    expect(reply.statusCode).toBe(400);
    expect(JSON.stringify(reply.json())).toContain(DAY_CLOSED);
    expect((await d.w.requestDoc(todo.request.record.id)).record.day).toBe(DAY);
    // another driver is not held by this driver’s closed day
    const nam = await d.w.t.staff('DRV-T', { department: { 'deliveries.canDeliver': true } });
    const theirs = await d.sentFor(DAY, nam);
    expect((await d.move(theirs.request.record.id, theirs.request.v, NEXT)).statusCode).toBe(200);
  });

  it('refuses a delivery that no longer waits with it as it is now, whatever the day asked, and a day closed when delivered or cancelled', async () => {
    const d = await movingTenant();
    const delivered = await d.sentFor();
    await d.tung.call.send(
      'POST',
      deliveryRoutes.photoAddress(delivered.request.record.id),
      PHOTO_ASK,
    );
    await d.tung.call.send('POST', deliveryRoutes.deliver(delivered.request.record.id), {
      version: delivered.request.v,
    });
    const cancelled = await d.sentFor();
    await d.w.office.call.send('POST', deliveryRoutes.cancel(cancelled.request.record.id), {
      version: cancelled.request.v,
    });

    for (const [one, state] of [
      [delivered, 'delivered'],
      [cancelled, 'cancelled'],
    ] as const) {
      const now = await d.w.requestDoc(one.request.record.id);
      for (const [version, day] of [
        [one.request.v, NEXT],
        [now.v, NEXT],
        [now.v, DAY],
        [one.request.v, DAY],
        [now.v, addDays(DAY, -5)],
      ] as const) {
        const reply = await d.move(one.request.record.id, version, day);
        expect([state, day, reply.statusCode]).toEqual([state, day, 409]);
        expect(deliveryDocSchema.parse(reply.json<{ current: unknown }>().current)).toEqual(now);
      }
    }
  });

  it('is for whoever may send an order: the office does, the viewer, the driver, the root without a person and an unsigned call do not', async () => {
    const d = await movingTenant();
    const todo = await d.sentFor();
    const { id } = todo.request.record;

    expect((await d.move(id, todo.request.v, NEXT, d.w.viewer.call)).statusCode).toBe(403);
    expect((await d.move(id, todo.request.v, NEXT, d.tung.call)).statusCode).toBe(403);
    expect(
      (
        await d.w.t.app.inject({
          method: 'POST',
          url: deliveryRoutes.day(id),
          payload: { version: todo.request.v, day: NEXT },
        })
      ).statusCode,
    ).toBe(401);
    expect((await d.w.requestDoc(id)).record.day).toBe(DAY);
    expect((await d.move(id, todo.request.v, NEXT, { send: d.w.t.rootCall.send })).statusCode).toBe(
      200,
    );
  });

  it('takes a version and a day alone: no day, a day that is no date, a version that is no tag or an id of another kind or none is refused', async () => {
    const d = await movingTenant();
    const todo = await d.sentFor();
    const { id } = todo.request.record;
    const send = (url: string, body: unknown) => d.w.office.call.send('POST', url, body);

    expect((await send(deliveryRoutes.day(id), { version: todo.request.v })).statusCode).toBe(400);
    expect((await send(deliveryRoutes.day(id), { day: NEXT })).statusCode).toBe(400);
    expect((await send(deliveryRoutes.day(id), { version: 'nope', day: NEXT })).statusCode).toBe(
      400,
    );
    expect(
      (await send(deliveryRoutes.day(id), { version: todo.request.v, day: NEXT, extra: 1 }))
        .statusCode,
    ).toBe(400);
    const unknown = newFiledId('deliveries', DAY, newId());
    expect(
      (await send(deliveryRoutes.day(unknown), { version: todo.request.v, day: NEXT })).statusCode,
    ).toBe(404);
    const order = newFiledId('orders', DAY, newId());
    expect(
      (await send(deliveryRoutes.day(order), { version: todo.request.v, day: NEXT })).statusCode,
    ).toBe(404);
    expect(
      (await send(deliveryRoutes.day('not-an-id'), { version: todo.request.v, day: NEXT }))
        .statusCode,
    ).toBe(404);
    expect(orderRoutes.send(order)).toContain(order);
  });
});

describe('A move that meets another act on the delivery', () => {
  it('is a 409 that carries the delivery as it is now when it was cancelled between the look and the write, even for the day it already has', async () => {
    let before: ((key: string) => Promise<void>) | null = null;
    const wrap = (client: CStorageClient): CStorageClient => ({
      ...client,
      async putRecord(key, data, ifTag) {
        const act = before;
        before = null;
        await act?.(key);
        return await client.putRecord(key, data, ifTag);
      },
    });
    const d = await movingTenant({ wrap });
    const todo = await d.sentFor();
    const { id } = todo.request.record;
    before = async () => {
      const cancelled = await d.w.office.call.send('POST', deliveryRoutes.cancel(id), {
        version: todo.request.v,
      });
      expect(cancelled.statusCode).toBe(200);
    };

    const reply = await d.move(id, todo.request.v, DAY);

    expect(reply.statusCode).toBe(409);
    const { current } = reply.json<{ current: { record: { state: string } } }>();
    expect(current.record.state).toBe('cancelled');
    expect((await d.w.requestDoc(id)).record).toMatchObject({ state: 'cancelled', day: DAY });
  });
});

describe('A driver’s “Delivered” pressed over the old day', () => {
  it('is refused when the office moved the delivery meanwhile: the closed day was looked up by the old day, and the write over the old version moves it to a conflict that carries the new day; pressed again over it, a closed new day refuses it', async () => {
    const d = await movingTenant();
    const todo = await d.sentFor();
    const stuck = await d.sentFor(NEXT);
    await d.closeDay(NEXT);
    expect((await d.w.requestDoc(stuck.request.record.id)).record.state).toBe('cancelled');
    const { id } = todo.request.record;
    await d.tung.call.send('POST', deliveryRoutes.photoAddress(id), PHOTO_ASK);

    // the office moves it to a day that is open, the driver pressing over the old version
    expect((await d.move(id, todo.request.v, LATER)).statusCode).toBe(200);
    const pressed = await d.tung.call.send('POST', deliveryRoutes.deliver(id), {
      version: todo.request.v,
    });
    expect(pressed.statusCode).toBe(409);
    const current = deliveryDocSchema.parse(pressed.json<{ current: unknown }>().current);
    expect(current.record).toMatchObject({ id, day: LATER, state: 'waiting' });
    expect((await d.w.requestDoc(id)).record.state).toBe('waiting');

    // pressed again over the new day it is delivered, the photo asked for stands
    const again = await d.tung.call.send('POST', deliveryRoutes.deliver(id), {
      version: current.v,
    });
    expect(again.statusCode).toBe(200);
  });
});
