import {
  addDays,
  type ActivityClient,
  type ActivityEntry,
  CStorageError,
  COPIES_CHECK_ROUTE,
  copyRoute,
  customerRoutes,
  dayCopy,
  type CStorageClient,
  deliveryDocSchema,
  photoAddressReplySchema,
  deliveryRoutes,
  orderListReplySchema,
  orderRoutes,
  savedDeliverySchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId, newVersion } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { docIn } from '../../tests/lists';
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

/** An activity log that keeps what it is sent in `logged`. */
function logTo(logged: ActivityEntry[]): ActivityClient {
  const none = () => Promise.resolve({ entries: [], next: null });
  return {
    mintToken: () => Promise.resolve('token'),
    readTarget: none,
    readActor: none,
    log: (entries) => {
      logged.push(...entries);
      return Promise.resolve();
    },
  };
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
    const reply = await deliver(driver, todo.request.record.id, todo.request.v);
    expect(reply.statusCode).toBe(200);
    return { ...todo, reply };
  };
  return { w, tung, nam, sentTo, ask, deliver, delivered };
}

describe('A day’s copy', () => {
  it('is the day’s list as it is stored, the same for everybody of the company whatever they may do, and empty for a day nothing was sent for', async () => {
    const d = await deliveryTenant();
    const mine = await d.sentTo();
    const other = await d.sentTo(d.nam);

    for (const reader of [d.w.office, d.tung, d.nam, d.w.someone, { call: d.w.t.rootCall }]) {
      const day = await d.w.deliveriesOn(DAY, reader.call);
      expect(day.records).toEqual([mine.request, other.request]);
      expect(day.closed).toEqual([]);
    }
    expect(await d.w.deliveriesOn('2026-01-01', d.tung.call)).toEqual({ records: [], closed: [] });
  });

  it('answers "no change" at the version the day stands at, a 401 unsigned and a 404 to a day that is no date; a write to another day leaves the version as it is', async () => {
    const d = await deliveryTenant();
    const { request } = await d.sentTo();
    const url = copyRoute(dayCopy('deliveries', DAY));
    const { version } = (await d.tung.call.get(url)).json<{ version: string }>();

    await d.w.confirmed(await d.w.made({ day: addDays(DAY, 1) }), d.tung);
    const same = await d.tung.call.get(`${url}?version=${version}`);
    expect(same.json()).toEqual({ changed: false, version });

    const asked = async () => {
      const held = {
        [dayCopy('deliveries', DAY)]: version,
        [dayCopy('deliveries', '2026-01-01')]: '',
      };
      return (await d.tung.call.send('POST', COPIES_CHECK_ROUTE, { held })).json<object>();
    };
    expect(await asked()).toEqual({ moved: [] });

    await d.deliver(d.tung, request.record.id, request.v);
    const moved = await d.tung.call.get(`${url}?version=${version}`);
    expect(moved.json()).toMatchObject({ changed: true });
    expect(await asked()).toEqual({ moved: [dayCopy('deliveries', DAY)] });

    expect((await d.w.t.app.inject({ method: 'GET', url })).statusCode).toBe(401);
    const none = copyRoute(dayCopy('deliveries', '2026-02-30'));
    expect((await d.tung.call.get(none)).statusCode).toBe(404);
  });

  it('holds every request of two sent at the same moment, and how a write moved the day comes with its answer', async () => {
    const d = await deliveryTenant();
    const drafts = [await d.w.made(), await d.w.made()];
    await Promise.all(drafts.map((draft) => d.w.confirmed(draft, d.tung)));
    const day = await d.w.deliveriesOn(DAY);
    expect(day.records).toHaveLength(2);

    const url = copyRoute(dayCopy('deliveries', DAY));
    const before = (await d.tung.call.get(url)).json<{ version: string }>().version;
    const [first] = day.records;
    const reply = await d.deliver(d.tung, first.record.id, first.v);
    const after = (await d.tung.call.get(url)).json<{ version: string }>().version;
    expect(savedDeliverySchema.parse(reply.json()).copy).toEqual({ before, after });
  });
});

describe('Rows 4, 5, 6, 13 and 14: Delivered', () => {
  it('Asking the photo’s address writes its record, then Delivered marks the request delivered with deliveredAt, then the order fulfilled; the office reads both, and an address for the photo', async () => {
    const d = await deliveryTenant();

    const done = await d.delivered();

    const { record } = savedDeliverySchema.parse(done.reply.json());
    expect(record.state).toBe('delivered');
    expect(typeof record.deliveredAt).toBe('number');
    const order = await d.w.read(DAY, done.order.order.id);
    expect(order.order).toMatchObject({
      state: 'fulfilled',
      request: { id: done.request.record.id },
    });
    const listed = orderListReplySchema.parse(
      (await d.w.office.call.get(orderRoutes.list(DAY, DAY))).json(),
    ).orders;
    expect(listed.find((one) => one.id === done.order.order.id)?.state).toBe('fulfilled');
    const photo = await d.w.office.call.get(deliveryRoutes.photo(DAY, record.id));
    expect(photoAddressReplySchema.parse(photo.json()).url).toContain(
      `/bucket/${d.w.t.keys.deliveryPhotoObject(DAY, record.id)}?`,
    );
    // the photo is a record of its own, outside the day's list, holding the object's name alone
    const stored = await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(DAY, record.id));
    expect(stored?.data).toEqual({ name: d.w.t.keys.deliveryPhotoObject(DAY, record.id) });
    const day = await d.w.t.client.getRecord(d.w.t.keys.deliveries(DAY));
    expect(JSON.stringify(day?.data)).not.toContain('.jpg');
  });

  it('Asking the photo’s address logs the request as it stands, so the history line can name its number, and holds neither the photo’s name nor its address', async () => {
    const logged: ActivityEntry[] = [];
    const d = await deliveryTenant({ activity: logTo(logged) });
    const todo = await d.sentTo();

    const reply = await d.ask(d.tung, todo.request.record.id);

    expect(reply.statusCode).toBe(200);
    const entry = logged.find((one) => one.action === 'delivery.photo');
    expect(entry?.targetId).toBe(todo.request.record.id);
    expect(entry?.memo.before).toEqual(todo.request.record);
    expect(entry?.memo.after).toEqual(todo.request.record);
    const text = JSON.stringify(entry);
    expect(text).not.toContain(d.w.t.keys.deliveryPhotoObject(DAY, todo.request.record.id));
    expect(text).not.toContain(photoAddressReplySchema.parse(reply.json()).url);
  });

  it('Delivered is the whole request, marked once, and only by its own driver: another driver, the office and the root are refused, and a request delivered is not changed, cancelled, sent again or delivered again', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.record.id;
    const { v: version } = todo.request;

    expect((await d.deliver(d.nam, id, version)).statusCode).toBe(403);
    expect((await d.deliver(d.w.office, id, version)).statusCode).toBe(403);
    expect((await d.deliver({ call: d.w.t.rootCall }, id, version)).statusCode).toBe(403);
    expect((await d.deliver(d.w.someone, id, version)).statusCode).toBe(403);
    expect((await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(DAY, id))) === null).toBe(true);
    expect((await d.deliver(d.tung, id, version)).statusCode).toBe(200);

    // again, over the version it was read at before: the request as it is, with nothing written
    const now = await d.w.requestDoc(DAY, id);
    const again = await d.deliver(d.tung, id, version);
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject(now);
    expect(await d.w.requestDoc(DAY, id)).toEqual(now);
    // over the version it is at: a conflict carrying the request as it is
    const twice = await d.deliver(d.tung, id, now.v);
    expect(twice.statusCode).toBe(409);
    expect(deliveryDocSchema.parse(twice.json<{ current: unknown }>().current)).toEqual(now);
    // the office cannot cancel it, nor its order, nor send the order again
    const cancelled = await d.w.office.call.send('POST', deliveryRoutes.cancel(DAY, id), {
      version: now.v,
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
    const id = todo.request.record.id;
    const { v: version } = todo.request;
    await d.ask(d.tung, id);

    for (const body of [
      { version, photo: 'data:image/png;base64,AAAA' },
      {},
      { version: 'nope' },
    ]) {
      const reply = await d.tung.call.send('POST', deliveryRoutes.deliver(DAY, id), body);
      expect(reply.statusCode, JSON.stringify(body)).toBe(400);
    }
    expect((await d.deliver(d.tung, id, newVersion())).statusCode).toBe(409);
    expect((await d.w.requestDoc(DAY, id)).record.state).toBe('waiting');
    expect((await d.deliver(d.tung, id, version)).statusCode).toBe(200);
    expect((await d.deliver(d.tung, newId(), version)).statusCode).toBe(404);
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
    const id = todo.request.record.id;

    const reply = await d.deliver(d.tung, id, todo.request.v, false);

    expect(reply.statusCode).toBe(400);
    expect(reply.json<{ details: string }>().details).toContain('photo');
    expect((await d.w.requestDoc(DAY, id)).record.state).toBe('waiting');
    expect((await d.w.read(DAY, todo.order.order.id)).order.state).toBe('confirmed');
    // another request's ask does not stand for this one
    const other = await d.sentTo();
    await d.ask(d.tung, other.request.record.id);
    expect((await d.deliver(d.tung, id, todo.request.v, false)).statusCode).toBe(400);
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

    const reply = await d.deliver(d.tung, todo.request.record.id, todo.request.v);

    expect(reply.statusCode).toBe(403);
  });

  it('A stop after the request is written leaves it delivered and its order confirmed, which reads fulfilled, alone and in the list; the order is read again when it moved, three tries, and then left', async () => {
    const f = flaky();
    const d = await deliveryTenant({ wrap: f.wrap });

    // the order's write fails: the call fails, the request is delivered, the order reads fulfilled
    const stopped = await d.sentTo();
    f.plan.on = (key) => (key.includes('.order.') ? 'throw' : null);
    const reply = await d.deliver(d.tung, stopped.request.record.id, stopped.request.v);
    f.plan.on = undefined;
    expect(reply.statusCode).toBe(503);
    expect((await d.w.requestDoc(DAY, stopped.request.record.id)).record.state).toBe('delivered');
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
    expect((await d.deliver(d.tung, once.request.record.id, once.request.v)).statusCode).toBe(200);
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
    expect((await d.deliver(d.tung, left.request.record.id, left.request.v)).statusCode).toBe(200);
    f.plan.on = undefined;
    expect(tries).toBe(3);
    expect((await d.w.read(DAY, left.order.order.id)).order.state).toBe('fulfilled');
  });

  it('A stop after the ask leaves a waiting request and a record of the photo’s name, which the next ask writes over; a day that moves at every try delivers nothing', async () => {
    const f = flaky();
    const d = await deliveryTenant({ wrap: f.wrap });
    const todo = await d.sentTo();
    const id = todo.request.record.id;

    f.plan.on = (key) => (key.includes('.deliveries.') ? 'throw' : null);
    const stopped = await d.deliver(d.tung, id, todo.request.v);
    f.plan.on = undefined;
    expect(stopped.statusCode).toBe(503);
    expect((await d.w.requestDoc(DAY, id)).record.state).toBe('waiting');
    expect((await d.tung.call.get(deliveryRoutes.photo(DAY, id))).statusCode).toBe(404);

    expect((await d.deliver(d.tung, id, todo.request.v)).statusCode).toBe(200);
    expect((await d.tung.call.get(deliveryRoutes.photo(DAY, id))).statusCode).toBe(200);

    // the day moves at every try: nothing is delivered, and the driver sends it again
    const racing = await d.sentTo();
    f.plan.on = (key) => (key.includes('.deliveries.') ? 'moved' : null);
    const lost = await d.deliver(d.tung, racing.request.record.id, racing.request.v);
    f.plan.on = undefined;
    expect(lost.statusCode).toBe(503);
    expect((await d.w.requestDoc(DAY, racing.request.record.id)).record.state).toBe('waiting');
    // the photo's record moving every time is a 503 at the ask, and nothing is delivered
    const busy = await d.sentTo();
    f.plan.on = (key) => (key.includes('delivery-photo') ? 'moved' : null);
    const refused = await d.ask(d.tung, busy.request.record.id);
    f.plan.on = undefined;
    expect(refused.statusCode).toBe(503);
    expect((await d.w.requestDoc(DAY, busy.request.record.id)).record.state).toBe('waiting');
  });
});

describe('Row 14: the order is fulfilled only while it is confirmed and names the request', () => {
  it('leaves an order that is no longer confirmed, no longer names the request, or is gone, as it is', async () => {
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

    const gone = await d.sentTo();
    await d.w.t.client.removeRecord(keys.order(DAY, gone.order.order.id));

    for (const todo of [moved, unlinked, gone]) {
      const reply = await d.deliver(d.tung, todo.request.record.id, todo.request.v);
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
    const id = todo.request.record.id;
    await d.w.office.call.send('POST', orderRoutes.cancel(DAY, todo.order.order.id), {
      version: todo.order.version,
    });

    const reply = await d.deliver(d.tung, id, todo.request.v);

    expect(reply.statusCode).toBe(409);
    expect(deliveryDocSchema.parse(reply.json<{ current: unknown }>().current).record.state).toBe(
      'cancelled',
    );
    expect((await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(DAY, id))) === null).toBe(true);
    expect((await d.w.requestDoc(DAY, id)).record.state).toBe('cancelled');
  });
});

describe('Rows 7 and 17: who reads a request’s photo', () => {
  it('A delivery’s photo is read by those who may see orders and by the driver who took it, by no one else; the photo of a request not delivered is a 404', async () => {
    const d = await deliveryTenant();
    const done = await d.delivered();
    const id = done.request.record.id;
    const waiting = await d.sentTo();
    const photo = deliveryRoutes.photo(DAY, id);

    for (const reader of [d.w.office, d.w.viewer, d.tung, { call: d.w.t.rootCall }]) {
      const reply = await reader.call.get(photo);
      expect(reply.statusCode).toBe(200);
      expect(photoAddressReplySchema.parse(reply.json()).url).toContain(
        `/bucket/${d.w.t.keys.deliveryPhotoObject(DAY, id)}?`,
      );
    }
    for (const reader of [d.nam, d.w.someone]) {
      expect((await reader.call.get(photo)).statusCode).toBe(403);
    }
    expect((await d.w.t.app.inject({ method: 'GET', url: photo })).statusCode).toBe(401);
    // a request not delivered has no photo
    const open = waiting.request.record.id;
    expect((await d.w.office.call.get(deliveryRoutes.photo(DAY, open))).statusCode).toBe(404);
    expect((await d.tung.call.get(deliveryRoutes.photo(DAY, open))).statusCode).toBe(404);
    expect((await d.w.office.call.get(deliveryRoutes.photo(DAY, 'nope'))).statusCode).toBe(404);
    // a request that is not there
    const none = newId();
    expect((await d.tung.call.get(deliveryRoutes.photo(DAY, none))).statusCode).toBe(404);
  });

  it('answers 500 naming the kind when a photo record does not parse', async () => {
    const d = await deliveryTenant();
    const done = await d.delivered();
    const id = done.request.record.id;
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
    await d.w.office.call.send('POST', deliveryRoutes.cancel(DAY, cancelled.request.record.id), {
      version: cancelled.request.v,
    });

    expect((await d.w.read(DAY, waiting.order.order.id)).order.request?.id).toBe(
      waiting.request.record.id,
    );
    expect((await d.w.read(DAY, done.order.order.id)).order.request?.id).toBe(
      done.request.record.id,
    );
    expect((await d.w.read(DAY, cancelled.order.order.id)).order.request).toBeNull();
  });
});

describe('A request’s cancel', () => {
  it('A stop after the request is cancelled leaves its order naming it, which reads as having none; the cancel pressed again writes no request, frees the order and enters nothing more', async () => {
    const f = flaky();
    const logged: ActivityEntry[] = [];
    const d = await deliveryTenant({ wrap: f.wrap, activity: logTo(logged) });
    const todo = await d.sentTo();
    const { id } = todo.request.record;
    const cancel = (version: string) =>
      d.w.office.call.send('POST', deliveryRoutes.cancel(DAY, id), { version });
    const stored = async () =>
      (await d.w.t.client.getRecord(d.w.t.keys.order(DAY, todo.order.order.id)))!.data;

    f.plan.on = (key) => (key.includes('.order.') ? 'throw' : null);
    expect((await cancel(todo.request.v)).statusCode).toBe(503);
    f.plan.on = undefined;
    const cancelled = await d.w.requestDoc(DAY, id);
    expect(cancelled.record.state).toBe('cancelled');
    expect(await stored()).toMatchObject({ request: { id } });
    expect((await d.w.read(DAY, todo.order.order.id)).order.request).toBeNull();

    const again = await cancel(todo.request.v);
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject(cancelled);
    expect(await stored()).toMatchObject({ state: 'confirmed', request: null });
    expect(logged.filter((one) => one.action === 'delivery.cancel')).toHaveLength(1);
    // read as cancelled already: a conflict with the request as it is
    expect((await cancel(cancelled.v)).statusCode).toBe(409);
  });
});

describe('Cases 6 to 11 and 13: the photo’s address', () => {
  it('Case 6: only the request’s own driver is given an address to send to; the root, the office and another driver are refused with a 403 and nothing is written', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.record.id;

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
      [done.request.record.id, 'delivered'],
      [cancelled.request.record.id, 'cancelled'],
    ] as const) {
      const reply = await d.ask(d.tung, id);
      expect(reply.statusCode).toBe(409);
      expect(deliveryDocSchema.parse(reply.json<{ current: unknown }>().current).record.state).toBe(
        state,
      );
    }
    expect((await d.ask(d.tung, newId())).statusCode).toBe(404);
    expect(
      (await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(DAY, cancelled.request.record.id))) ===
        null,
    ).toBe(true);
  });

  it('Cases 9, 10 and 11: the address is for one object named by the back end, signs the type and the exact length, lives five minutes and is the same on a second ask; a picture that is not a JPEG, a length of none or over 200 KB, or a body with more is a 400', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.record.id;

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
    const id = done.request.record.id;
    const waiting = await d.sentTo();

    const reply = await d.w.office.call.get(deliveryRoutes.photo(DAY, id));
    const url = photoAddressReplySchema.parse(reply.json()).url;

    expect(queryOf(url).get('X-Amz-Expires')).toBe('300');
    expect(queryOf(url).get('X-Amz-SignedHeaders')).toBe('host');
    expect((await d.nam.call.get(deliveryRoutes.photo(DAY, id))).statusCode).toBe(403);
    expect(
      (await d.w.office.call.get(deliveryRoutes.photo(DAY, waiting.request.record.id))).statusCode,
    ).toBe(404);
  });

  it('Case 13: with no photo store set, asking an address is a 503 and nothing is written, so no driver can deliver (the delivered mark is a 400), a read address is a 503 and every other route runs', async () => {
    const d = await deliveryTenant({ photoStore: null });
    const todo = await d.sentTo();
    const id = todo.request.record.id;

    expect((await d.ask(d.tung, id)).statusCode).toBe(503);
    expect((await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(DAY, id))) === null).toBe(true);
    expect((await d.w.requestDoc(DAY, id, d.tung.call)).record.state).toBe('waiting');
    expect((await d.w.office.call.get(orderRoutes.list(DAY, DAY))).statusCode).toBe(200);
    // no address could be asked for, so the photo is missing and delivering is refused: no driver can deliver
    expect((await d.deliver(d.tung, id, todo.request.v, false)).statusCode).toBe(400);
    // a delivered request's photo reads as none address: the record is there, the store is not
    await d.w.t.client.putRecord(
      d.w.t.keys.deliveryPhoto(DAY, id),
      { name: d.w.t.keys.deliveryPhotoObject(DAY, id) },
      null,
    );
    expect((await d.deliver(d.tung, id, todo.request.v, false)).statusCode).toBe(200);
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
    const doc = await docIn(w.t.rootCall, 'customers', w.ids.lan);
    const put = await w.t.rootCall.send('PUT', customerRoutes.one(w.ids.lan), {
      version: doc.v,
      name: doc.record.name,
      extra: { phone: '0903111001', address: '12 Nguyễn Trãi' },
    });
    expect(put.statusCode).toBe(200);
    const request = await w.requestDoc(DAY, sent.order.request!.id, driver.call);
    const send = async () => {
      await driver.call.send(
        'POST',
        deliveryRoutes.photoAddress(DAY, request.record.id),
        PHOTO_ASK,
      );
      const reply = await driver.call.send('POST', deliveryRoutes.deliver(DAY, request.record.id), {
        version: request.v,
      });
      expect(reply.statusCode).toBe(200);
      return savedDeliverySchema.parse(reply.json()).record;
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
    const now = await docIn(gone.w.t.rootCall, 'customers', gone.w.ids.lan);
    const del = await gone.w.t.rootCall.send('DELETE', customerRoutes.one(gone.w.ids.lan), {
      version: now.v,
    });
    expect(del.statusCode).toBe(200);
    expect((await gone.send()).customer.extra).toEqual({});
  });

  it('never changes a phone or an address the copy already holds', async () => {
    const w = await ordersTenant(cs);
    const driver = await w.t.staff('DRV-K', { department: rights });
    const sent = await w.confirmed(await w.made({ customerId: w.ids.anh }), driver);
    const doc = await docIn(w.t.rootCall, 'customers', w.ids.anh);
    await w.t.rootCall.send('PUT', customerRoutes.one(w.ids.anh), {
      version: doc.v,
      name: doc.record.name,
      extra: { phone: '0999999999', address: 'mới' },
    });
    const request = await w.requestDoc(DAY, sent.order.request!.id, driver.call);
    await driver.call.send('POST', deliveryRoutes.photoAddress(DAY, request.record.id), PHOTO_ASK);
    const reply = await driver.call.send('POST', deliveryRoutes.deliver(DAY, request.record.id), {
      version: request.v,
    });
    expect(savedDeliverySchema.parse(reply.json()).record.customer.extra).toEqual({
      phone: '0901 111 222',
      address: '12 Lê Lợi',
    });
  });
});
