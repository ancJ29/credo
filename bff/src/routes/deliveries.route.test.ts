import {
  addDays,
  type ActivityClient,
  type ActivityEntry,
  CStorageError,
  customerDocSchema,
  customerRoutes,
  type CStorageClient,
  deliveryDocSchema,
  deliveryListReplySchema,
  photoAddressReplySchema,
  deliveryRoutes,
  orderListReplySchema,
  orderRoutes,
  ROUTES,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, ordersTenant, PHOTO_ASK } from '../../tests/orders';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** The query of a signed address, read as the store would read it. */
const queryOf = (url: string) => new URL(url).searchParams;

/** A client that fails or moves the write of a chosen key, while its plan names it. */
function flaky() {
  const plan: { on?: (key: string) => 'throw' | 'moved' | null } = {};
  const wrap = (client: CStorageClient): CStorageClient => ({
    ...client,
    async putRecord(key, data, ifTag) {
      const what = plan.on?.(key) ?? null;
      if (what === 'throw') throw new CStorageError(503, 'down');
      if (what === 'moved') return 'moved';
      return await client.putRecord(key, data, ifTag);
    },
  });
  return { plan, wrap };
}

/** A tenant with its office, two drivers who may sign in and deliver, and the calls a delivery makes. */
async function deliveryTenant(options: Parameters<typeof ordersTenant>[1] = {}) {
  const w = await ordersTenant(cs, options);
  const tung = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
  const nam = await w.t.staff('DRV-T', { department: { 'deliveries.canDeliver': true } });
  /** An order confirmed to a driver, and its request as the driver reads it. */
  const sentTo = async (driver = tung, over: object = {}) => {
    const sent = await w.confirmed(await w.made(over), driver);
    const request = await w.requestDoc(DAY, sent.order.request!.id, driver.call);
    return { order: sent, request };
  };
  /** The phone's two calls: ask where to send the photo (unless told not to), then mark delivered. The
   * answer is the deliver's. */
  const ask = (driver: { call: typeof tung.call }, id: string, body: unknown = PHOTO_ASK) =>
    driver.call.send('POST', deliveryRoutes.photoAddress(DAY, id), body);
  const deliver = async (
    driver: { call: typeof tung.call },
    id: string,
    version: string,
    asked = true,
  ) => {
    if (asked) await ask(driver, id);
    return await driver.call.send('POST', deliveryRoutes.deliver(DAY, id), { version });
  };
  const delivered = async (driver = tung) => {
    const todo = await sentTo(driver);
    const reply = await deliver(driver, todo.request.request.id, todo.request.version);
    expect(reply.statusCode).toBe(200);
    return { ...todo, reply };
  };
  return { w, tung, nam, sentTo, ask, deliver, delivered };
}

describe('Rows 2 and 16: the driver’s list', () => {
  it('My deliveries answers the caller’s own requests of the day, those waiting first and then those delivered, each by number; the cancelled are left out and another driver’s never are', async () => {
    const d = await deliveryTenant();
    const first = await d.sentTo();
    const second = await d.sentTo();
    const third = await d.sentTo();
    const fourth = await d.sentTo();
    await d.sentTo(d.nam);
    await d.w.office.call.send('POST', deliveryRoutes.cancel(DAY, third.request.request.id), {
      version: third.request.version,
    });
    await d.deliver(d.tung, first.request.request.id, first.request.version);

    const reply = await d.tung.call.get(ROUTES.myDeliveries + `?day=${DAY}`);

    expect(reply.statusCode).toBe(200);
    const { deliveries } = deliveryListReplySchema.parse(reply.json());
    expect(deliveries.map((one) => [one.number, one.state])).toEqual([
      [second.request.request.number, 'waiting'],
      [fourth.request.request.number, 'waiting'],
      [first.request.request.number, 'delivered'],
    ]);
    expect(deliveries.every((one) => one.driver.id === d.tung.employee.id)).toBe(true);
    expect(
      deliveryListReplySchema.parse(
        (await d.tung.call.get(`${ROUTES.myDeliveries}?day=2026-01-01`)).json(),
      ).deliveries,
    ).toEqual([]);
  });

  it('also answers, before the day’s own and oldest first, the caller’s own still waiting of the six days before it: not one of seven days back, a delivered one, a cancelled one, nor another driver’s', async () => {
    const d = await deliveryTenant();
    const on = async (back: number, driver = d.tung) => {
      const day = addDays(DAY, -back);
      const sent = await d.w.confirmed(await d.w.made({ day }), driver);
      return { day, request: await d.w.requestDoc(day, sent.order.request!.id, driver.call) };
    };
    const yesterday = await on(1);
    const sixBack = await on(6);
    await on(7);
    const done = await on(2);
    const cancelled = await on(3);
    await on(1, d.nam);
    const today = (await d.sentTo()).request;
    await d.tung.call.send(
      'POST',
      deliveryRoutes.photoAddress(done.day, done.request.request.id),
      PHOTO_ASK,
    );
    expect(
      (
        await d.tung.call.send('POST', deliveryRoutes.deliver(done.day, done.request.request.id), {
          version: done.request.version,
        })
      ).statusCode,
    ).toBe(200);
    await d.w.office.call.send(
      'POST',
      deliveryRoutes.cancel(cancelled.day, cancelled.request.request.id),
      { version: cancelled.request.version },
    );

    const reply = await d.tung.call.get(ROUTES.myDeliveries + `?day=${DAY}`);

    expect(reply.statusCode).toBe(200);
    const { deliveries } = deliveryListReplySchema.parse(reply.json());
    expect(deliveries.map((one) => [one.day, one.number, one.state])).toEqual([
      [sixBack.day, sixBack.request.request.number, 'waiting'],
      [yesterday.day, yesterday.request.request.number, 'waiting'],
      [DAY, today.request.number, 'waiting'],
    ]);
  });

  it('keeps two of the caller’s waiting requests of one earlier day in the order of their numbers', async () => {
    const d = await deliveryTenant();
    const day = addDays(DAY, -1);
    const first = await d.w.confirmed(await d.w.made({ day }), d.tung);
    const second = await d.w.confirmed(await d.w.made({ day }), d.tung);

    const reply = await d.tung.call.get(ROUTES.myDeliveries + `?day=${DAY}`);

    const { deliveries } = deliveryListReplySchema.parse(reply.json());
    expect(deliveries.map((one) => one.number)).toEqual([
      first.order.request!.number,
      second.order.request!.number,
    ]);
  });

  it('answers 403 to the root and to anyone not allowed to deliver, 401 unsigned, and 400 to a day that is no date', async () => {
    const d = await deliveryTenant();
    const url = `${ROUTES.myDeliveries}?day=${DAY}`;

    expect((await d.w.t.rootCall.get(url)).statusCode).toBe(403);
    expect((await d.w.office.call.get(url)).statusCode).toBe(403);
    expect((await d.w.someone.call.get(url)).statusCode).toBe(403);
    expect((await d.w.t.app.inject({ method: 'GET', url })).statusCode).toBe(401);
    expect((await d.tung.call.get(`${ROUTES.myDeliveries}?day=nope`)).statusCode).toBe(400);
  });
});

describe('Rows 4, 5, 6, 13 and 14: Delivered', () => {
  it('Asking the photo’s address writes its record, then Delivered marks the request delivered with deliveredAt, then the order fulfilled; the office reads both, and an address for the photo', async () => {
    const d = await deliveryTenant();

    const done = await d.delivered();

    const doc = deliveryDocSchema.parse(done.reply.json());
    expect(doc.request.state).toBe('delivered');
    expect(typeof doc.request.deliveredAt).toBe('number');
    const order = await d.w.read(DAY, done.order.order.id);
    expect(order.order).toMatchObject({
      state: 'fulfilled',
      request: { id: done.request.request.id },
    });
    const listed = orderListReplySchema.parse(
      (await d.w.office.call.get(orderRoutes.list(DAY, DAY))).json(),
    ).orders;
    expect(listed.find((one) => one.id === done.order.order.id)?.state).toBe('fulfilled');
    const photo = await d.w.office.call.get(deliveryRoutes.photo(DAY, doc.request.id));
    expect(photoAddressReplySchema.parse(photo.json()).url).toContain(
      `/bucket/${d.w.t.keys.deliveryPhotoObject(DAY, doc.request.id)}?`,
    );
    // the photo is a record of its own, outside the day's prefix, holding the object's name alone
    const stored = await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(DAY, doc.request.id));
    expect(stored?.data).toEqual({ name: d.w.t.keys.deliveryPhotoObject(DAY, doc.request.id) });
    const day = await d.w.t.client.listRecords(d.w.t.keys.deliveryDayPrefix(DAY));
    expect(
      day.records.some((one) => one.key === d.w.t.keys.deliveryPhoto(DAY, doc.request.id)),
    ).toBe(false);
  });

  it('Asking the photo’s address logs the request as it stands, so the history line can name its number, and holds neither the photo’s name nor its address', async () => {
    const logged: ActivityEntry[] = [];
    const none = () => Promise.resolve({ entries: [], next: null });
    const activity: ActivityClient = {
      mintToken: () => Promise.resolve('token'),
      readTarget: none,
      readActor: none,
      log: (entries) => {
        logged.push(...entries);
        return Promise.resolve();
      },
    };
    const d = await deliveryTenant({ activity });
    const todo = await d.sentTo();

    const reply = await d.ask(d.tung, todo.request.request.id);

    expect(reply.statusCode).toBe(200);
    const entry = logged.find((one) => one.action === 'delivery.photo');
    expect(entry?.targetId).toBe(todo.request.request.id);
    expect(entry?.memo.before).toEqual(todo.request.request);
    expect(entry?.memo.after).toEqual(todo.request.request);
    const text = JSON.stringify(entry);
    expect(text).not.toContain(d.w.t.keys.deliveryPhotoObject(DAY, todo.request.request.id));
    expect(text).not.toContain(photoAddressReplySchema.parse(reply.json()).url);
  });

  it('Delivered is the whole request, marked once, and only by its own driver: another driver, the office and the root are refused, and a request delivered is not changed, cancelled, sent again or delivered again', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.request.id;
    const { version } = todo.request;

    expect((await d.deliver(d.nam, id, version)).statusCode).toBe(403);
    expect((await d.deliver(d.w.office, id, version)).statusCode).toBe(403);
    expect((await d.deliver({ call: d.w.t.rootCall }, id, version)).statusCode).toBe(403);
    expect((await d.deliver(d.w.someone, id, version)).statusCode).toBe(403);
    expect((await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(DAY, id))) === null).toBe(true);
    expect((await d.deliver(d.tung, id, version)).statusCode).toBe(200);

    // again, over the old version or the new: a conflict carrying the request as it is
    const again = await d.deliver(d.tung, id, version);
    expect(again.statusCode).toBe(409);
    expect(deliveryDocSchema.parse(again.json<{ current: unknown }>().current).request.state).toBe(
      'delivered',
    );
    const now = await d.w.requestDoc(DAY, id);
    expect((await d.deliver(d.tung, id, now.version)).statusCode).toBe(409);
    // the office cannot cancel it, nor its order, nor send the order again
    const cancelled = await d.w.office.call.send('POST', deliveryRoutes.cancel(DAY, id), {
      version: now.version,
    });
    expect(cancelled.statusCode).toBe(409);
    const order = await d.w.read(DAY, todo.order.order.id);
    expect(order.order.state).toBe('fulfilled');
    const orderCancel = await d.w.office.call.send(
      'POST',
      orderRoutes.cancel(DAY, order.order.id),
      { version: order.version },
    );
    expect(orderCancel.statusCode).toBe(409);
    expect((await d.w.read(DAY, order.order.id)).order.state).toBe('fulfilled');
    const resend = await d.w.office.call.send('POST', orderRoutes.send(DAY, order.order.id), {
      version: order.version,
      driverId: d.nam.employee.id,
      day: DAY,
    });
    expect(resend.statusCode).toBe(409);
  });

  it('Delivered takes the version read alone: a photo in the body, no version or a version that moved delivers nothing', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.request.id;
    const { version } = todo.request;
    await d.ask(d.tung, id);

    for (const body of [
      { version, photo: 'data:image/png;base64,AAAA' },
      {},
      { version: 'nope' },
    ]) {
      const reply = await d.tung.call.send('POST', deliveryRoutes.deliver(DAY, id), body);
      expect(reply.statusCode, JSON.stringify(body)).toBe(400);
    }
    expect((await d.deliver(d.tung, id, 'f'.repeat(64))).statusCode).toBe(409);
    expect((await d.w.requestDoc(DAY, id)).request.state).toBe('waiting');
    expect((await d.deliver(d.tung, id, version)).statusCode).toBe(200);
    expect(
      (await d.deliver(d.tung, '00000000-0000-4000-8000-000000000000', version)).statusCode,
    ).toBe(404);
    expect((await d.deliver(d.tung, 'not-an-id', version)).statusCode).toBe(404);
    expect(
      (
        await d.w.t.app.inject({
          method: 'POST',
          url: deliveryRoutes.deliver(DAY, id),
          payload: { version },
        })
      ).statusCode,
    ).toBe(401);
  });

  it('Case 4: Delivered with no address asked for that request is a 400 naming the photo, and the request stays waiting', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.request.id;

    const reply = await d.deliver(d.tung, id, todo.request.version, false);

    expect(reply.statusCode).toBe(400);
    expect(reply.json<{ details: string }>().details).toContain('photo');
    expect((await d.w.requestDoc(DAY, id)).request.state).toBe('waiting');
    expect((await d.w.read(DAY, todo.order.order.id)).order.state).toBe('confirmed');
    // another request's ask does not stand for this one
    const other = await d.sentTo();
    await d.ask(d.tung, other.request.request.id);
    expect((await d.deliver(d.tung, id, todo.request.version, false)).statusCode).toBe(400);
  });

  it('A driver who is no longer allowed to deliver is refused', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const read = (await d.w.t.rootCall.get('/api/staff-setup')).json<{
      setup: { departments: { id: string; permissions: object }[] };
      version: string;
    }>();
    const departments = read.setup.departments.map((unit) => ({
      ...unit,
      permissions: { ...unit.permissions, 'deliveries.canDeliver': false },
    }));
    await d.w.t.rootCall.send('PUT', '/api/staff-setup', {
      setup: { ...read.setup, departments },
      version: read.version,
    });

    const reply = await d.deliver(d.tung, todo.request.request.id, todo.request.version);

    expect(reply.statusCode).toBe(403);
  });

  it('A stop after the request is written leaves it delivered and its order confirmed, which reads fulfilled, alone and in the list; the order is read again when it moved, three tries, and then left', async () => {
    const f = flaky();
    const d = await deliveryTenant({ wrap: f.wrap });

    // the order's write fails: the call fails, the request is delivered, the order reads fulfilled
    const stopped = await d.sentTo();
    f.plan.on = (key) => (key.includes('.order.') ? 'throw' : null);
    const reply = await d.deliver(d.tung, stopped.request.request.id, stopped.request.version);
    f.plan.on = undefined;
    expect(reply.statusCode).toBe(503);
    expect((await d.w.requestDoc(DAY, stopped.request.request.id)).request.state).toBe('delivered');
    const stored = await d.w.t.client.getRecord(d.w.t.keys.order(DAY, stopped.order.order.id));
    expect((stored?.data as { state: string }).state).toBe('confirmed');
    expect((await d.w.read(DAY, stopped.order.order.id)).order.state).toBe('fulfilled');
    const listed = orderListReplySchema.parse(
      (await d.w.office.call.get(orderRoutes.list(DAY, DAY))).json(),
    ).orders;
    expect(listed.find((one) => one.id === stopped.order.order.id)?.state).toBe('fulfilled');
    // the office cannot cancel it either, as it is confirmed in the record
    const order = await d.w.read(DAY, stopped.order.order.id);
    const cancel = await d.w.office.call.send('POST', orderRoutes.cancel(DAY, order.order.id), {
      version: order.version,
    });
    expect(cancel.statusCode).toBe(409);

    // the order moves once: it is read again and fulfilled
    const once = await d.sentTo();
    let moves = 0;
    f.plan.on = (key) => (key.includes('.order.') && moves++ < 1 ? 'moved' : null);
    expect(
      (await d.deliver(d.tung, once.request.request.id, once.request.version)).statusCode,
    ).toBe(200);
    f.plan.on = undefined;
    const saved = await d.w.t.client.getRecord(d.w.t.keys.order(DAY, once.order.order.id));
    expect((saved?.data as { state: string }).state).toBe('fulfilled');

    // the order moves every time: three tries, then it is left, and the call still answers 200
    const left = await d.sentTo();
    let tries = 0;
    f.plan.on = (key) => {
      if (!key.includes('.order.')) return null;
      tries += 1;
      return 'moved';
    };
    expect(
      (await d.deliver(d.tung, left.request.request.id, left.request.version)).statusCode,
    ).toBe(200);
    f.plan.on = undefined;
    expect(tries).toBe(3);
    expect((await d.w.read(DAY, left.order.order.id)).order.state).toBe('fulfilled');
  });

  it('A stop after the ask leaves a waiting request and a record of the photo’s name, which the next ask writes over; a request moved meanwhile is a conflict', async () => {
    const f = flaky();
    const d = await deliveryTenant({ wrap: f.wrap });
    const todo = await d.sentTo();
    const id = todo.request.request.id;

    f.plan.on = (key) => (key.includes('.delivery.') ? 'throw' : null);
    const stopped = await d.deliver(d.tung, id, todo.request.version);
    f.plan.on = undefined;
    expect(stopped.statusCode).toBe(503);
    expect((await d.w.requestDoc(DAY, id)).request.state).toBe('waiting');
    expect((await d.tung.call.get(deliveryRoutes.photo(DAY, id))).statusCode).toBe(404);

    expect((await d.deliver(d.tung, id, todo.request.version)).statusCode).toBe(200);
    expect((await d.tung.call.get(deliveryRoutes.photo(DAY, id))).statusCode).toBe(200);

    // the request moves between the read and the write
    const racing = await d.sentTo();
    f.plan.on = (key) => (key.includes('.delivery.') ? 'moved' : null);
    const lost = await d.deliver(d.tung, racing.request.request.id, racing.request.version);
    f.plan.on = undefined;
    expect(lost.statusCode).toBe(409);
    // the photo's record moving every time is a 503 at the ask, and nothing is delivered
    const busy = await d.sentTo();
    f.plan.on = (key) => (key.includes('delivery-photo') ? 'moved' : null);
    const refused = await d.ask(d.tung, busy.request.request.id);
    f.plan.on = undefined;
    expect(refused.statusCode).toBe(503);
    expect((await d.w.requestDoc(DAY, busy.request.request.id)).request.state).toBe('waiting');
  });
});

describe('Row 14: the order is fulfilled only while it is confirmed and names the request', () => {
  it('leaves an order that is no longer confirmed, or no longer names the request, as it is', async () => {
    const d = await deliveryTenant();
    const moved = await d.sentTo();
    const unlinked = await d.sentTo();
    const keys = d.w.t.keys;
    const put = async (id: string, patch: object) => {
      const key = keys.order(DAY, id);
      const held = (await d.w.t.client.getRecord(key))!;
      await d.w.t.client.putRecord(key, { ...(held.data as object), ...patch }, held.tag);
    };
    await put(moved.order.order.id, { state: 'cancelled' });
    await put(unlinked.order.order.id, { request: null });

    for (const todo of [moved, unlinked]) {
      const reply = await d.deliver(d.tung, todo.request.request.id, todo.request.version);
      expect(reply.statusCode).toBe(200);
    }

    const left = (await d.w.t.client.getRecord(keys.order(DAY, moved.order.order.id)))!;
    expect((left.data as { state: string }).state).toBe('cancelled');
    const other = (await d.w.t.client.getRecord(keys.order(DAY, unlinked.order.order.id)))!;
    expect((other.data as { state: string }).state).toBe('confirmed');
  });
});

describe('Row 8: the office cancelled it first', () => {
  it('A request the office cancelled before Delivered was sent tells the driver so (409 with the request as it is), and nothing is delivered', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.request.id;
    await d.w.office.call.send('POST', orderRoutes.cancel(DAY, todo.order.order.id), {
      version: todo.order.version,
    });

    const reply = await d.deliver(d.tung, id, todo.request.version);

    expect(reply.statusCode).toBe(409);
    expect(deliveryDocSchema.parse(reply.json<{ current: unknown }>().current).request.state).toBe(
      'cancelled',
    );
    expect((await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(DAY, id))) === null).toBe(true);
    const mine = deliveryListReplySchema.parse(
      (await d.tung.call.get(`${ROUTES.myDeliveries}?day=${DAY}`)).json(),
    );
    expect(mine.deliveries).toEqual([]);
  });
});

describe('Rows 7 and 17: who reads a request and its photo', () => {
  it('A delivery’s photo is read by those who may see orders and by the driver who took it, by no one else; the photo of a request not delivered is a 404; a request is read by the same', async () => {
    const d = await deliveryTenant();
    const done = await d.delivered();
    const id = done.request.request.id;
    const waiting = await d.sentTo();
    const photo = deliveryRoutes.photo(DAY, id);

    for (const reader of [d.w.office, d.w.viewer, d.tung, { call: d.w.t.rootCall }]) {
      const reply = await reader.call.get(photo);
      expect(reply.statusCode).toBe(200);
      expect(photoAddressReplySchema.parse(reply.json()).url).toContain(
        `/bucket/${d.w.t.keys.deliveryPhotoObject(DAY, id)}?`,
      );
      expect((await reader.call.get(deliveryRoutes.one(DAY, id))).statusCode).toBe(200);
    }
    for (const reader of [d.nam, d.w.someone]) {
      expect((await reader.call.get(photo)).statusCode).toBe(403);
      expect((await reader.call.get(deliveryRoutes.one(DAY, id))).statusCode).toBe(403);
    }
    expect((await d.w.t.app.inject({ method: 'GET', url: photo })).statusCode).toBe(401);
    // a request not delivered has no photo; its own driver reads it, another driver does not
    const open = waiting.request.request.id;
    expect((await d.w.office.call.get(deliveryRoutes.photo(DAY, open))).statusCode).toBe(404);
    expect((await d.tung.call.get(deliveryRoutes.photo(DAY, open))).statusCode).toBe(404);
    expect((await d.tung.call.get(deliveryRoutes.one(DAY, open))).statusCode).toBe(200);
    expect((await d.nam.call.get(deliveryRoutes.one(DAY, open))).statusCode).toBe(403);
    expect((await d.w.office.call.get(deliveryRoutes.photo(DAY, 'nope'))).statusCode).toBe(404);
    // a request that is not there
    const none = '00000000-0000-4000-8000-000000000000';
    expect((await d.tung.call.get(deliveryRoutes.photo(DAY, none))).statusCode).toBe(404);
  });

  it('answers 500 naming the kind when a photo record does not parse', async () => {
    const d = await deliveryTenant();
    const done = await d.delivered();
    const id = done.request.request.id;
    await d.w.t.client.putRecord(d.w.t.keys.deliveryPhoto(DAY, id), { nothing: 'useful' });

    const reply = await d.w.office.call.get(deliveryRoutes.photo(DAY, id));

    expect(reply.statusCode).toBe(500);
    expect(reply.body).not.toContain(id);
  });
});

describe('Row 15: an order’s request is shown while it waits or is delivered', () => {
  it('shows a waiting and a delivered request on its order, and none once the request is cancelled', async () => {
    const d = await deliveryTenant();
    const waiting = await d.sentTo();
    const done = await d.delivered();
    const cancelled = await d.sentTo();
    await d.w.office.call.send('POST', deliveryRoutes.cancel(DAY, cancelled.request.request.id), {
      version: cancelled.request.version,
    });

    expect((await d.w.read(DAY, waiting.order.order.id)).order.request?.id).toBe(
      waiting.request.request.id,
    );
    expect((await d.w.read(DAY, done.order.order.id)).order.request?.id).toBe(
      done.request.request.id,
    );
    expect((await d.w.read(DAY, cancelled.order.order.id)).order.request).toBeNull();
  });
});

describe('Cases 6 to 11 and 13: the photo’s address', () => {
  it('Case 6: only the request’s own driver is given an address to send to; the root, the office and another driver are refused with a 403 and nothing is written', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.request.id;

    for (const who of [d.nam, d.w.office, d.w.someone, { call: d.w.t.rootCall }]) {
      expect((await d.ask(who, id)).statusCode).toBe(403);
    }
    expect(
      (
        await d.w.t.app.inject({
          method: 'POST',
          url: deliveryRoutes.photoAddress(DAY, id),
          payload: PHOTO_ASK,
        })
      ).statusCode,
    ).toBe(401);
    expect((await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(DAY, id))) === null).toBe(true);
    expect((await d.ask(d.tung, id)).statusCode).toBe(200);
  });

  it('Case 7: a request already delivered or cancelled gets no address, a 409 carrying it as it is now, and a request that is not there a 404', async () => {
    const d = await deliveryTenant();
    const done = await d.delivered();
    const cancelled = await d.sentTo();
    await d.w.office.call.send('POST', orderRoutes.cancel(DAY, cancelled.order.order.id), {
      version: cancelled.order.version,
    });

    for (const [id, state] of [
      [done.request.request.id, 'delivered'],
      [cancelled.request.request.id, 'cancelled'],
    ] as const) {
      const reply = await d.ask(d.tung, id);
      expect(reply.statusCode).toBe(409);
      expect(
        deliveryDocSchema.parse(reply.json<{ current: unknown }>().current).request.state,
      ).toBe(state);
    }
    expect((await d.ask(d.tung, '00000000-0000-4000-8000-000000000000')).statusCode).toBe(404);
    expect(
      (await d.w.t.client.getRecord(
        d.w.t.keys.deliveryPhoto(DAY, cancelled.request.request.id),
      )) === null,
    ).toBe(true);
  });

  it('Cases 9, 10 and 11: the address is for one object named by the back end, signs the type and the exact length, lives five minutes and is the same on a second ask; a picture that is not a JPEG, a length of none or over 200 KB, or a body with more is a 400', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.request.id;

    const first = await d.ask(d.tung, id, { type: 'image/jpeg', bytes: 1234 });
    const again = await d.ask(d.tung, id, { type: 'image/jpeg', bytes: 1234 });

    expect(first.statusCode).toBe(200);
    const url = photoAddressReplySchema.parse(first.json()).url;
    const name = d.w.t.keys.deliveryPhotoObject(DAY, id);
    expect(new URL(url).pathname).toBe(`/bucket/${name}`);
    expect(name).toBe(`${d.w.t.id}/${DAY}/${id}.jpg`);
    expect(queryOf(url).get('X-Amz-Expires')).toBe('300');
    expect(queryOf(url).get('X-Amz-SignedHeaders')).toBe('content-length;content-type;host');
    // the same name again; the signature differs only with the clock
    expect(new URL(photoAddressReplySchema.parse(again.json()).url).pathname).toBe(
      `/bucket/${name}`,
    );
    const other = await d.ask(d.tung, id, { type: 'image/jpeg', bytes: 1235 });
    expect(
      queryOf(photoAddressReplySchema.parse(other.json()).url).get('X-Amz-Signature'),
    ).not.toBe(queryOf(url).get('X-Amz-Signature'));
    expect((await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(DAY, id)))?.data).toEqual({
      name,
    });
    // nothing the phone sends names a folder or a key
    expect((await d.ask(d.tung, id, { ...PHOTO_ASK, name: '../x', folder: 'y' })).statusCode).toBe(
      400,
    );

    for (const body of [
      { type: 'image/png', bytes: 10 },
      { type: 'image/webp', bytes: 10 },
      { type: 'image/jpeg', bytes: 0 },
      { type: 'image/jpeg', bytes: 200 * 1024 + 1 },
      { type: 'image/jpeg' },
      null,
    ]) {
      expect((await d.ask(d.tung, id, body)).statusCode, JSON.stringify(body)).toBe(400);
    }
    expect((await d.ask(d.tung, id, { type: 'image/jpeg', bytes: 200 * 1024 })).statusCode).toBe(
      200,
    );
  });

  it('Case 8: a read address goes to those who may read the request, only once it is delivered, and lives five minutes', async () => {
    const d = await deliveryTenant();
    const done = await d.delivered();
    const id = done.request.request.id;
    const waiting = await d.sentTo();

    const reply = await d.w.office.call.get(deliveryRoutes.photo(DAY, id));
    const url = photoAddressReplySchema.parse(reply.json()).url;

    expect(queryOf(url).get('X-Amz-Expires')).toBe('300');
    expect(queryOf(url).get('X-Amz-SignedHeaders')).toBe('host');
    expect((await d.nam.call.get(deliveryRoutes.photo(DAY, id))).statusCode).toBe(403);
    expect(
      (await d.w.office.call.get(deliveryRoutes.photo(DAY, waiting.request.request.id))).statusCode,
    ).toBe(404);
  });

  it('Case 13: with no photo store set, asking an address is a 503 and nothing is written, so no driver can deliver (the delivered mark is a 400), a read address is a 503 and every other route runs', async () => {
    const d = await deliveryTenant({ photoStore: null });
    const todo = await d.sentTo();
    const id = todo.request.request.id;

    expect((await d.ask(d.tung, id)).statusCode).toBe(503);
    expect((await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(DAY, id))) === null).toBe(true);
    expect((await d.tung.call.get(deliveryRoutes.one(DAY, id))).statusCode).toBe(200);
    expect((await d.w.office.call.get(orderRoutes.list(DAY, DAY))).statusCode).toBe(200);
    // no address could be asked for, so the photo is missing and delivering is refused: no driver can deliver
    expect((await d.deliver(d.tung, id, todo.request.version, false)).statusCode).toBe(400);
    // a delivered request's photo reads as none address: the record is there, the store is not
    await d.w.t.client.putRecord(
      d.w.t.keys.deliveryPhoto(DAY, id),
      { name: d.w.t.keys.deliveryPhotoObject(DAY, id) },
      null,
    );
    expect((await d.deliver(d.tung, id, todo.request.version, false)).statusCode).toBe(200);
    expect((await d.w.office.call.get(deliveryRoutes.photo(DAY, id))).statusCode).toBe(503);
  });
});

describe('The delivery keeps where it went', () => {
  const rights = {
    'deliveries.canDeliver': true,
    'customers.canView': true,
    'customers.canEdit': true,
  };
  /** An order of the customer with neither a phone nor an address, its customer then given both. */
  async function lanFilled(department: Record<string, boolean>) {
    const w = await ordersTenant(cs);
    const driver = await w.t.staff('DRV-K', { department });
    const sent = await w.confirmed(await w.made({ customerId: w.ids.lan }), driver);
    const doc = customerDocSchema.parse(
      (await w.t.rootCall.get(customerRoutes.one(w.ids.lan))).json(),
    );
    const put = await w.t.rootCall.send('PUT', customerRoutes.one(w.ids.lan), {
      version: doc.version,
      name: doc.customer.name,
      extra: { phone: '0903111001', address: '12 Nguyễn Trãi' },
    });
    expect(put.statusCode).toBe(200);
    const request = await w.requestDoc(DAY, sent.order.request!.id, driver.call);
    const send = async () => {
      await driver.call.send(
        'POST',
        deliveryRoutes.photoAddress(DAY, request.request.id),
        PHOTO_ASK,
      );
      const reply = await driver.call.send(
        'POST',
        deliveryRoutes.deliver(DAY, request.request.id),
        {
          version: request.version,
        },
      );
      expect(reply.statusCode).toBe(200);
      return deliveryDocSchema.parse(reply.json()).request;
    };
    return { w, sent, send, doc };
  }

  it('fills the copy’s empty phone and address from the customer’s record for a driver who may see and change customers, and the order’s own copy stays as it was', async () => {
    const d = await lanFilled(rights);

    const request = await d.send();

    expect(request.customer.extra).toEqual({ phone: '0903111001', address: '12 Nguyễn Trãi' });
    expect(request.state).toBe('delivered');
    const order = await d.w.read(DAY, d.sent.order.id);
    expect(order.order.customer.extra).toEqual({});
  });

  it('writes the delivery as today for a driver without the right, and when the customer was deleted since', async () => {
    const plain = await lanFilled({ 'deliveries.canDeliver': true });
    expect((await plain.send()).customer.extra).toEqual({});

    const gone = await lanFilled(rights);
    const now = customerDocSchema.parse(
      (await gone.w.t.rootCall.get(customerRoutes.one(gone.w.ids.lan))).json(),
    );
    const del = await gone.w.t.rootCall.send('DELETE', customerRoutes.one(gone.w.ids.lan), {
      version: now.version,
    });
    expect(del.statusCode).toBe(204);
    expect((await gone.send()).customer.extra).toEqual({});
  });

  it('never changes a phone or an address the copy already holds', async () => {
    const w = await ordersTenant(cs);
    const driver = await w.t.staff('DRV-K', { department: rights });
    const sent = await w.confirmed(await w.made({ customerId: w.ids.anh }), driver);
    const doc = customerDocSchema.parse(
      (await w.t.rootCall.get(customerRoutes.one(w.ids.anh))).json(),
    );
    await w.t.rootCall.send('PUT', customerRoutes.one(w.ids.anh), {
      version: doc.version,
      name: doc.customer.name,
      extra: { phone: '0999999999', address: 'mới' },
    });
    const request = await w.requestDoc(DAY, sent.order.request!.id, driver.call);
    await driver.call.send('POST', deliveryRoutes.photoAddress(DAY, request.request.id), PHOTO_ASK);
    const reply = await driver.call.send('POST', deliveryRoutes.deliver(DAY, request.request.id), {
      version: request.version,
    });
    expect(deliveryDocSchema.parse(reply.json()).request.customer.extra).toEqual({
      phone: '0901 111 222',
      address: '12 Lê Lợi',
    });
  });
});
