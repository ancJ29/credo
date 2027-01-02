import {
  addDays,
  type ActivityEntry,
  CStorageError,
  closeRequestFor,
  DAY_CLOSED,
  DEFAULT_LINE,
  driverDay,
  PHOTOS_FULL,
  reconciliationRoutes,
  type CopiesReply,
  COPIES_ROUTE,
  copyRoute,
  customerRoutes,
  dayCopy,
  type CStorageClient,
  deliveryDocSchema,
  DAY_MS,
  deliveryPhotoReplySchema,
  storedPhotoRecordSchema,
  photoAddressReplySchema,
  deliveryRoutes,
  newFiledId,
  orderRoutes,
  savedDeliverySchema,
  withheldFrom,
  vietnamAt,
} from '@credo/shared';
import { OWN_LINE_STATUSES_STORIES } from '@credo/shared/demo';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId, newVersion } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { docIn } from '../../tests/lists';
import { putPart } from '../../tests/settings';
import { DAY, logTo, ordersTenant, PHOTO_ASK } from '../../tests/orders';
import { DEMO_OWN_LINE, DEMO_PREPARED_LINE } from '@credo/shared/demo';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** The query of a signed address, read as the store would read it. */
const queryOf = (url: string) => new URL(url).searchParams;

/** The name of the object a delivery's photo link keeps, as the ask wrote it. */
async function objectOf(d: Awaited<ReturnType<typeof deliveryTenant>>, id: string) {
  const link = await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(id));
  return (link?.data as { photos: { name: string }[] }).photos.at(-1)!.name;
}

/** A client that fails or moves the write of a chosen key, while its plan names it. */
function flaky() {
  const plan: {
    on?: (key: string) => 'throw' | 'moved' | null;
    unreadable?: (key: string) => boolean;
    /** Runs before the versions of lists are asked, once the plan sets it. */
    beforeTags?: (names: string[]) => Promise<void>;
  } = {};
  const wrap = (client: CStorageClient): CStorageClient => ({
    ...client,
    async tags(names) {
      await plan.beforeTags?.(names);
      return await client.tags(names);
    },
    async getRecord(key) {
      if (plan.unreadable?.(key)) throw new CStorageError(null, 'c-storage did not answer');
      return await client.getRecord(key);
    },
    async putRecord(key, data, ifTag) {
      const what = plan.on?.(key) ?? null;
      if (what === 'throw') throw new CStorageError(503, 'down');
      if (what === 'moved') return 'moved';
      return await client.putRecord(key, data, ifTag);
    },
    async putRecords(writes) {
      const what = writes.map(({ key }) => plan.on?.(key) ?? null).find(Boolean) ?? null;
      if (what === 'throw') throw new CStorageError(503, 'down');
      if (what === 'moved') return 'moved';
      return await client.putRecords(writes);
    },
  });
  return { plan, wrap };
}

/** A tenant with its office, two drivers who may sign in and deliver, and the calls a delivery makes. */
async function deliveryTenant(
  options: Parameters<typeof ordersTenant>[1] = {},
  /** What the drivers hold beside delivering. */
  more: Record<string, boolean> = {},
) {
  const w = await ordersTenant(cs, options);
  const rights = { 'deliveries.canDeliver': true, ...more };
  const tung = await w.t.staff('DRV-S', { department: rights });
  const nam = await w.t.staff('DRV-T', { department: rights });
  /** An order confirmed to a driver, and its request as the office reads it (a driver is sent no price of its lines). */
  const sentTo = async (driver = tung, over: object = {}) => {
    const sent = await w.confirmed(await w.made(over), driver);
    const request = await w.requestDoc(sent.record.request!.id);
    return { order: sent, request };
  };
  /** The phone's two calls: ask where to send the photo (unless told not to), then mark delivered. The
   * answer is the deliver's. */
  const ask = (driver: { call: typeof tung.call }, id: string, body: unknown = PHOTO_ASK) =>
    driver.call.send('POST', deliveryRoutes.photoAddress(id), body);
  const deliver = async (
    driver: { call: typeof tung.call },
    id: string,
    version: string,
    asked = true,
  ) => {
    if (asked) await ask(driver, id);
    return await driver.call.send('POST', deliveryRoutes.deliver(id), { version });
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
  it('is the day’s list as it is stored, whole to who may see notes or orders and a driver’s own notes to the driver, and empty for a day nothing was sent for', async () => {
    const d = await deliveryTenant();
    const mine = await d.sentTo();
    const other = await d.sentTo(d.nam);

    const stored = [mine.request, other.request];
    for (const reader of [d.w.office, { call: d.w.t.rootCall }]) {
      expect((await d.w.deliveriesOn(DAY, reader.call)).records).toEqual(stored);
    }
    // who delivers is sent the total of each delivery of their own and no price of its lines, and who carries
    // none and may see neither is sent none
    for (const [reader, own] of [
      [d.tung, mine],
      [d.nam, other],
    ] as const) {
      const day = await d.w.deliveriesOn(DAY, reader.call);
      expect(day.records).toEqual(withheldFrom([own.request], 'collect'));
      expect(day.records.map(({ record }) => record.total)).toEqual([own.request.record.total]);
    }
    expect((await d.w.deliveriesOn(DAY, d.w.someone.call)).records).toEqual([]);
    expect(await d.w.deliveriesOn('2026-01-01', d.tung.call)).toEqual({ records: [] });
  });

  it('answers "no change" at the version the day stands at, a 401 unsigned and a 404 to a day that is no date; a write to another made-day’s list leaves the version as it is', async () => {
    const d = await deliveryTenant();
    const { request } = await d.sentTo();
    const url = copyRoute(dayCopy('deliveries', DAY));
    const { version } = (await d.tung.call.get(url)).json<{ version: string }>();

    // another made-day's list, the day after: this one is not touched
    await d.w.confirmed(await d.w.made(), d.tung, {
      id: newFiledId('deliveries', addDays(DAY, 1), newId()),
    });
    const same = await d.tung.call.get(`${url}?version=${version}`);
    expect(same.json()).toEqual({ changed: false, version });

    const asked = async () => {
      const held = {
        [dayCopy('deliveries', DAY)]: version,
        [dayCopy('deliveries', '2026-01-01')]: '',
      };
      const reply = await d.tung.call.send('POST', COPIES_ROUTE, { held });
      return Object.keys(reply.json<CopiesReply>().moved);
    };
    expect(await asked()).toEqual([]);

    await d.deliver(d.tung, request.record.id, request.v);
    const moved = await d.tung.call.get(`${url}?version=${version}`);
    expect(moved.json()).toMatchObject({ changed: true });
    expect(await asked()).toEqual([dayCopy('deliveries', DAY)]);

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
    // a driver's copy is told by a version that names what it holds, and a write's answer by the list's tags
    const tag = (version: string) => version.split('.')[0];
    const before = (await d.tung.call.get(url)).json<{ version: string }>().version;
    const [first] = day.records;
    const reply = await d.deliver(d.tung, first.record.id, first.v);
    const after = (await d.tung.call.get(url)).json<{ version: string }>().version;
    expect(before).toBe(`${tag(before)}.c.w`);
    expect(savedDeliverySchema.parse(reply.json()).copy).toEqual({
      before: tag(before),
      after: tag(after),
    });
  });
});

describe('Rows 4, 5, 6, 13 and 14: Delivered', () => {
  it('Asking the photo’s address writes its record, then Delivered marks the request delivered with deliveredAt, then the order fulfilled; the office reads both, and an address for the photo', async () => {
    const d = await deliveryTenant({}, { 'orders.canView': true });

    const done = await d.delivered();

    const { record, order: fulfilled } = savedDeliverySchema.parse(done.reply.json());
    expect(record.state).toBe('delivered');
    expect(typeof record.deliveredAt).toBe('number');
    const order = await d.w.read(DAY, done.order.record.id);
    // the answer carries the order as the act left it, so no page that holds its day draws the old one
    expect(fulfilled).toMatchObject(withheldFrom(order, 'collect'));
    expect(fulfilled!.copy).toMatchObject({ before: done.order.copy.after });
    expect(order.record).toMatchObject({
      state: 'fulfilled',
      request: { id: done.request.record.id },
    });
    const listed = await d.w.shownOn(DAY);
    expect(listed.find((one) => one.id === done.order.record.id)?.state).toBe('fulfilled');
    const photo = await d.w.office.call.get(deliveryRoutes.photo(record.id));
    const name = await objectOf(d, record.id);
    expect(deliveryPhotoReplySchema.parse(photo.json()).photos[0].url).toContain(
      `/bucket/${name}?`,
    );
    // the photo is a record of its own, outside the day's list, holding the object's name and its record's id
    const stored = await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(record.id));
    expect(stored?.data).toEqual({
      photos: [{ name, photo: expect.stringMatching(/^[0-9A-Z]{26}$/) as string }],
    });
    const day = await d.w.t.client.getRecord(d.w.t.keys.deliveries(DAY));
    expect(JSON.stringify(day?.data)).not.toContain('.jpg');
  });

  it('Delivered for a walk-in buyer’s order keeps the buyer as the order has them (no customer’s record is read to fill them) and fulfils the order', async () => {
    const d = await deliveryTenant();
    const order = await d.w.made({
      customerId: undefined,
      walkIn: { name: 'Khách lẻ', phone: '0901111222', address: '5 Hai Bà Trưng' },
    });
    const sent = await d.w.confirmed(order, d.tung);
    const request = await d.w.requestDoc(sent.record.request!.id, d.tung.call);

    const reply = await d.deliver(d.tung, request.record.id, request.v);

    expect(reply.statusCode).toBe(200);
    const { record } = savedDeliverySchema.parse(reply.json());
    expect(record.state).toBe('delivered');
    expect(record.customer).toMatchObject({ walkIn: true, name: 'Khách lẻ' });
    expect(await d.w.storedOrder(sent.record.id)).toMatchObject({
      state: 'fulfilled',
      customer: { walkIn: true, name: 'Khách lẻ' },
    });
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
    expect(text).not.toContain(await objectOf(d, todo.request.record.id));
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
    expect((await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(id))) === null).toBe(true);
    expect((await d.deliver(d.tung, id, version)).statusCode).toBe(200);

    // again, over the version it was read at before: the request as it is, with nothing written
    const now = await d.w.requestDoc(id);
    const again = await d.deliver(d.tung, id, version);
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject(withheldFrom(now, 'collect'));
    expect(await d.w.requestDoc(id)).toEqual(now);
    // over the version it is at: a conflict carrying the request as it is
    const twice = await d.deliver(d.tung, id, now.v);
    expect(twice.statusCode).toBe(409);
    // the driver is sent the request as it is, without a price of its lines
    expect(deliveryDocSchema.parse(twice.json<{ current: unknown }>().current)).toEqual(
      withheldFrom(now, 'collect'),
    );
    // the office cannot cancel it, nor its order, nor send the order again
    const cancelled = await d.w.office.call.send('POST', deliveryRoutes.cancel(id), {
      version: now.v,
    });
    expect(cancelled.statusCode).toBe(409);
    const order = await d.w.read(DAY, todo.order.record.id);
    expect(order.record.state).toBe('fulfilled');
    const orderCancel = await d.w.office.call.send('POST', orderRoutes.cancel(order.record.id), {
      version: order.v,
    });
    expect(orderCancel.statusCode).toBe(409);
    expect((await d.w.read(DAY, order.record.id)).record.state).toBe('fulfilled');
    const resend = await d.w.office.call.send('POST', orderRoutes.send(order.record.id), {
      id: newFiledId('deliveries', DAY, newId()),
      version: order.v,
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
      const reply = await d.tung.call.send('POST', deliveryRoutes.deliver(id), body);
      expect(reply.statusCode, JSON.stringify(body)).toBe(400);
    }
    expect((await d.deliver(d.tung, id, newVersion())).statusCode).toBe(409);
    expect((await d.w.requestDoc(id)).record.state).toBe('waiting');
    expect((await d.deliver(d.tung, id, version)).statusCode).toBe(200);
    expect(
      (await d.deliver(d.tung, newFiledId('deliveries', DAY, newId()), version)).statusCode,
    ).toBe(404);
    expect((await d.deliver(d.tung, 'not-an-id', version)).statusCode).toBe(404);
    expect(
      (
        await d.w.t.app.inject({
          method: 'POST',
          url: deliveryRoutes.deliver(id),
          payload: { version },
        })
      ).statusCode,
    ).toBe(401);
  });

  it('Delivered with no address asked for that request is a 400 naming the photo, and the request stays waiting', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.record.id;

    const reply = await d.deliver(d.tung, id, todo.request.v, false);

    expect(reply.statusCode).toBe(400);
    expect(reply.json<{ details: string }>().details).toContain('photo');
    expect((await d.w.requestDoc(id)).record.state).toBe('waiting');
    expect((await d.w.read(DAY, todo.order.record.id)).record.state).toBe('confirmed');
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

  it('A person with no right to deliver, asking the photo’s address or delivering, is refused and the refusal is entered with its target', async () => {
    const logged: ActivityEntry[] = [];
    const d = await deliveryTenant({ activity: logTo(logged) });
    const todo = await d.sentTo();
    const id = todo.request.record.id;

    const asked = await d.ask(d.w.office, id);
    const delivered = await d.w.office.call.send('POST', deliveryRoutes.deliver(id), {
      version: todo.request.v,
    });

    expect([asked.statusCode, delivered.statusCode]).toEqual([403, 403]);
    for (const action of ['delivery.photo', 'delivery.deliver']) {
      const entry = logged.find((one) => one.action === action && one.memo.outcome === 'refused');
      expect(entry?.targetId, action).toBe(id);
    }
  });

  it('A stop of the order’s write writes nothing: the request stays waiting and its order confirmed, and a 503 is answered; the day is read again when it moved once, and moving at every try is a 503 with nothing delivered', async () => {
    const f = flaky();
    const d = await deliveryTenant({ wrap: f.wrap });

    // the order's write fails: nothing is delivered, the request waits and its order stays confirmed
    const stopped = await d.sentTo();
    f.plan.on = (key) => (key.includes('.orders.') ? 'throw' : null);
    const reply = await d.deliver(d.tung, stopped.request.record.id, stopped.request.v);
    f.plan.on = undefined;
    expect(reply.statusCode).toBe(503);
    expect((await d.w.requestDoc(stopped.request.record.id)).record.state).toBe('waiting');
    expect((await d.w.storedOrder(stopped.order.record.id)).state).toBe('confirmed');
    expect((await d.w.read(DAY, stopped.order.record.id)).record.state).toBe('confirmed');
    // the office can still cancel it, as it is confirmed and not delivered
    const order = await d.w.read(DAY, stopped.order.record.id);
    const cancel = await d.w.office.call.send('POST', orderRoutes.cancel(order.record.id), {
      version: order.v,
    });
    expect(cancel.statusCode).toBe(200);

    // the write moves once: both lists are read again, and the request is delivered with its order fulfilled
    const once = await d.sentTo();
    let moves = 0;
    f.plan.on = (key) => (key.includes('.orders.') && moves++ < 1 ? 'moved' : null);
    expect((await d.deliver(d.tung, once.request.record.id, once.request.v)).statusCode).toBe(200);
    f.plan.on = undefined;
    expect((await d.w.requestDoc(once.request.record.id)).record.state).toBe('delivered');
    expect((await d.w.storedOrder(once.order.record.id)).state).toBe('fulfilled');

    // the write moves every time: three tries, and nothing is delivered
    const left = await d.sentTo();
    let tries = 0;
    f.plan.on = (key) => {
      if (!key.includes('.orders.')) return null;
      tries += 1;
      return 'moved';
    };
    expect((await d.deliver(d.tung, left.request.record.id, left.request.v)).statusCode).toBe(503);
    f.plan.on = undefined;
    expect(tries).toBe(3);
    expect((await d.w.requestDoc(left.request.record.id)).record.state).toBe('waiting');
    expect((await d.w.read(DAY, left.order.record.id)).record.state).toBe('confirmed');
  });

  it('An order’s day that cannot be read stops the Delivered: a 503, and the request stays waiting, never delivered with its order left', async () => {
    const f = flaky();
    const d = await deliveryTenant({ wrap: f.wrap });
    const todo = await d.sentTo();
    const id = todo.request.record.id;

    f.plan.unreadable = (key) => key.includes('.orders.');
    const down = await d.deliver(d.tung, id, todo.request.v);
    f.plan.unreadable = undefined;

    expect(down.statusCode).toBe(503);
    expect((await d.w.requestDoc(id)).record.state).toBe('waiting');
    expect((await d.w.storedOrder(todo.order.record.id)).state).toBe('confirmed');
    expect((await d.deliver(d.tung, id, todo.request.v)).statusCode).toBe(200);
    expect((await d.w.storedOrder(todo.order.record.id)).state).toBe('fulfilled');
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
    expect((await d.w.requestDoc(id)).record.state).toBe('waiting');
    expect((await d.tung.call.get(deliveryRoutes.photo(id))).statusCode).toBe(404);

    expect((await d.deliver(d.tung, id, todo.request.v)).statusCode).toBe(200);
    expect((await d.tung.call.get(deliveryRoutes.photo(id))).statusCode).toBe(200);

    // the day moves at every try: nothing is delivered, and the driver sends it again
    const racing = await d.sentTo();
    f.plan.on = (key) => (key.includes('.deliveries.') ? 'moved' : null);
    const lost = await d.deliver(d.tung, racing.request.record.id, racing.request.v);
    f.plan.on = undefined;
    expect(lost.statusCode).toBe(503);
    expect((await d.w.requestDoc(racing.request.record.id)).record.state).toBe('waiting');
    // the photo's record moving every time is a 503 at the ask, and nothing is delivered
    const busy = await d.sentTo();
    f.plan.on = (key) => (key.includes('delivery-photo') ? 'moved' : null);
    const refused = await d.ask(d.tung, busy.request.record.id);
    f.plan.on = undefined;
    expect(refused.statusCode).toBe(503);
    expect((await d.w.requestDoc(busy.request.record.id)).record.state).toBe('waiting');
  });
});

describe('the order is fulfilled only while it is confirmed and names the request', () => {
  it('leaves an order that is no longer confirmed, no longer names the request, or is gone, as it is', async () => {
    const d = await deliveryTenant();
    const moved = await d.sentTo();
    const unlinked = await d.sentTo();
    await d.w.alterOrder(moved.order.record.id, { state: 'cancelled' });
    await d.w.alterOrder(unlinked.order.record.id, { request: null });

    const gone = await d.sentTo();
    await d.w.alterOrder(gone.order.record.id, null);

    for (const todo of [moved, unlinked, gone]) {
      const reply = await d.deliver(d.tung, todo.request.record.id, todo.request.v);
      expect(reply.statusCode).toBe(200);
    }

    expect((await d.w.storedOrder(moved.order.record.id)).state).toBe('cancelled');
    expect((await d.w.storedOrder(unlinked.order.record.id)).state).toBe('confirmed');
  });
});

describe('The press and what it moved', () => {
  const saved = (logged: ActivityEntry[], action: string) =>
    logged.filter((one) => one.action === action && one.memo.outcome === 'saved');

  it('own-statuses#15: Delivered enters the order it fulfilled and the rule that did it, and the cancel of a waiting request moves nothing', async () => {
    const logged: ActivityEntry[] = [];
    const d = await deliveryTenant({ activity: logTo(logged) });
    const done = await d.delivered();
    const [entry] = saved(logged, 'delivery.deliver');
    expect(entry.memo.moved).toEqual([
      {
        kind: 'order',
        id: done.order.record.id,
        from: 'confirmed',
        to: 'fulfilled',
        rule: 'delivered-fulfils',
      },
    ]);
    expect(entry.memo.passed).toEqual([]);
    const todo = await d.sentTo();
    await d.w.office.call.send('POST', deliveryRoutes.cancel(todo.request.record.id), {
      version: todo.request.v,
    });
    expect(saved(logged, 'delivery.cancel')[0].memo).not.toHaveProperty('moved');
  });

  it('own-statuses#15: an order cancelled with its waiting delivery enters the delivery it cancelled and the rule it passed', async () => {
    const logged: ActivityEntry[] = [];
    const d = await deliveryTenant({ activity: logTo(logged) });
    const todo = await d.sentTo();
    await d.w.office.call.send('POST', orderRoutes.cancel(todo.order.record.id), {
      version: todo.order.v,
    });
    const [entry] = saved(logged, 'order.cancel');
    expect(entry.memo.moved).toEqual([
      {
        kind: 'request',
        id: todo.request.record.id,
        from: 'waiting',
        to: 'cancelled',
        rule: null,
      },
    ]);
    // the order's own cancel stands: the rule that would take it back where it stood is passed
    expect(entry.memo.passed).toEqual(['cancelled-frees']);
  });

  it('own-statuses#13: Delivered pressed again after its answer was lost is one press: one entry, the order moved once', async () => {
    const logged: ActivityEntry[] = [];
    const d = await deliveryTenant({ activity: logTo(logged) });
    const todo = await d.sentTo();
    const first = await d.deliver(d.tung, todo.request.record.id, todo.request.v);
    const again = await d.deliver(d.tung, todo.request.record.id, todo.request.v);
    expect([first.statusCode, again.statusCode]).toEqual([200, 200]);
    expect(saved(logged, 'delivery.deliver')).toHaveLength(1);
    expect((await d.w.storedOrder(todo.order.record.id)).state).toBe('fulfilled');
  });
});

describe('The company’s own rules at the press', () => {
  it('own-statuses#9: a stored line the check refuses is a fault at the press, and nothing is written', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    await putPart(d.w.t.client, d.w.t.id, 'line', {
      steps: [],
      stock: { hold: 'packed', out: 'delivered' },
    });
    const cancelled = await d.w.office.call.send(
      'POST',
      deliveryRoutes.cancel(todo.request.record.id),
      { version: todo.request.v },
    );
    expect(cancelled.statusCode).toBe(500);
    expect((await d.w.requestDoc(todo.request.record.id)).record.state).toBe('waiting');
  });
});

describe('Moves inside a stage, under the second config', () => {
  const standingOf = (record: { state: string; status?: string }) => record.status ?? record.state;
  const saved = (logged: ActivityEntry[], action: string) =>
    logged.filter((one) => one.action === action && one.memo.outcome === 'saved');

  /** A delivery waiting on its driver, under the second config. */
  async function moving(logged: ActivityEntry[] = []) {
    const d = await deliveryTenant({ activity: logTo(logged) }, { 'orders.canView': true });
    await putPart(d.w.t.client, d.w.t.id, 'line', DEMO_OWN_LINE);
    return { d, todo: await d.sentTo() };
  }

  it.each(Object.entries(OWN_LINE_STATUSES_STORIES))(
    'own-statuses#8: %s, the order and the delivery standing as the one table says after each press',
    async (_name, story) => {
      const d = await deliveryTenant();
      await putPart(d.w.t.client, d.w.t.id, 'line', DEMO_OWN_LINE);
      const order = await d.w.confirmed(await d.w.made(), d.tung);
      const id = order.record.request!.id;
      const orderId = order.record.id;
      const read = async () => ({
        order: await d.w.storedOrder(orderId),
        delivery: (await d.w.requestDoc(id)).record,
        orderV: (await d.w.ordersOn(DAY)).records.find(({ record }) => record.id === orderId)!.v,
        deliveryV: (await d.w.requestDoc(id)).v,
      });
      for (const { press, order: wantOrder, delivery: wantDelivery } of story) {
        if (press !== 'confirm') {
          const now = await read();
          const reply =
            press === 'deliver'
              ? await d.deliver(d.tung, id, now.deliveryV)
              : press === 'cancel-order'
                ? await d.w.office.call.send('POST', orderRoutes.cancel(orderId), {
                    version: now.orderV,
                  })
                : press === 'cancel-delivery'
                  ? await d.w.office.call.send('POST', deliveryRoutes.cancel(id), {
                      version: now.deliveryV,
                    })
                  : await d.tung.call.send('POST', deliveryRoutes.status(id), {
                      version: now.deliveryV,
                      status: press.slice('move-delivery:'.length),
                    });
          expect(reply.statusCode, press).toBe(200);
        }
        const after = await read();
        expect(standingOf(after.order), `${press}: the order`).toBe(wantOrder);
        expect(standingOf(after.delivery), `${press}: the delivery`).toBe(wantDelivery);
      }
    },
  );

  it('own-statuses#8: the driver’s move answers the delivery as it stands and the order the rule moved, and enters the rule', async () => {
    const logged: ActivityEntry[] = [];
    const { d, todo } = await moving(logged);
    const reply = await d.tung.call.send('POST', deliveryRoutes.status(todo.request.record.id), {
      version: todo.request.v,
      status: 'left',
    });
    expect(reply.statusCode).toBe(200);
    const answer = savedDeliverySchema.parse(reply.json());
    expect(answer.record.status).toBe('left');
    expect(answer.order?.record).toMatchObject({ state: 'confirmed', status: 'left' });
    const [entry] = saved(logged, 'delivery.status');
    expect(entry.memo.moved).toEqual([
      {
        kind: 'order',
        id: todo.order.record.id,
        from: 'confirmed',
        to: 'left',
        rule: 'on-its-way',
      },
    ]);
  });

  it('own-statuses#16: a move the map lacks, to a status of another stage or none at all, is refused with its reason and writes nothing', async () => {
    const { d, todo } = await moving();
    const id = todo.request.record.id;
    for (const status of ['delivered', 'nothing-like-it', 'waiting']) {
      const reply = await d.tung.call.send('POST', deliveryRoutes.status(id), {
        version: todo.request.v,
        status,
      });
      expect(reply.statusCode, status).toBe(409);
      expect(reply.json<{ details: string }>().details, status).toBe('flow:no-move');
    }
    expect((await d.w.requestDoc(id)).v).toBe(todo.request.v);
    expect(await d.w.storedOrder(todo.order.record.id)).not.toHaveProperty('status');
  });

  it('own-statuses#16: a company that sets nothing has no move, so every one is refused', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const reply = await d.tung.call.send('POST', deliveryRoutes.status(todo.request.record.id), {
      version: todo.request.v,
      status: 'waiting',
    });
    expect(reply.statusCode).toBe(409);
    const order = await d.w.office.call.send('POST', orderRoutes.status(todo.order.record.id), {
      version: todo.order.v,
      status: 'confirmed',
    });
    expect(order.statusCode).toBe(409);
  });

  it('own-statuses#16: a delivery is moved by its own driver or whoever edits deliveries, and by nobody else', async () => {
    const { d, todo } = await moving();
    const id = todo.request.record.id;
    const body = { version: todo.request.v, status: 'left' };
    for (const other of [d.nam, d.w.someone, d.w.viewer]) {
      const reply = await other.call.send('POST', deliveryRoutes.status(id), body);
      expect(reply.statusCode).toBe(403);
    }
    expect((await d.w.requestDoc(id)).v).toBe(todo.request.v);
    const office = await d.w.office.call.send('POST', deliveryRoutes.status(id), body);
    expect(office.statusCode).toBe(200);
  });

  it('own-statuses#16: an order is moved by whoever edits orders, and by nobody else', async () => {
    const d = await deliveryTenant();
    await putPart(d.w.t.client, d.w.t.id, 'line', DEMO_PREPARED_LINE);
    const order = await d.w.confirmed(await d.w.made(), d.tung);
    const body = { version: order.v, status: 'prepared' };
    for (const other of [d.tung, d.w.viewer]) {
      const reply = await other.call.send('POST', orderRoutes.status(order.record.id), body);
      expect(reply.statusCode).toBe(403);
    }
    expect((await d.w.storedOrder(order.record.id)).state).toBe('confirmed');
    const reply = await d.w.office.call.send('POST', orderRoutes.status(order.record.id), body);
    expect(reply.statusCode).toBe(200);
    expect(await d.w.storedOrder(order.record.id)).toMatchObject({ status: 'prepared' });
    // pressed again after its answer was lost: answered as it stands; to another status, a conflict with the order as it is
    const again = await d.w.office.call.send('POST', orderRoutes.status(order.record.id), body);
    expect(again.statusCode).toBe(200);
    const stale = await d.w.office.call.send('POST', orderRoutes.status(order.record.id), {
      version: order.v,
      status: 'confirmed',
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json<{ current: { record: { status: string } } }>().current.record.status).toBe(
      'prepared',
    );
  });

  it('own-statuses#8: an order moved by the office answers the order and, where its delivery stays, none', async () => {
    const logged: ActivityEntry[] = [];
    const d = await deliveryTenant({ activity: logTo(logged) });
    await putPart(d.w.t.client, d.w.t.id, 'line', DEMO_PREPARED_LINE);
    const order = await d.w.confirmed(await d.w.made(), d.tung);
    const reply = await d.w.office.call.send('POST', orderRoutes.status(order.record.id), {
      version: order.v,
      status: 'prepared',
    });
    expect(reply.statusCode).toBe(200);
    expect(reply.json<{ request: unknown }>().request).toBeNull();
    const [entry] = saved(logged, 'order.status');
    expect(entry.memo.after).toMatchObject({ state: 'confirmed', status: 'prepared' });
    expect(entry.memo).not.toHaveProperty('moved');
  });

  it('own-statuses#13: a move pressed again after its answer was lost is answered as it stands, with one entry; any other version is a 409 with the record', async () => {
    const logged: ActivityEntry[] = [];
    const { d, todo } = await moving(logged);
    const id = todo.request.record.id;
    const body = { version: todo.request.v, status: 'left' };
    const first = await d.tung.call.send('POST', deliveryRoutes.status(id), body);
    const again = await d.tung.call.send('POST', deliveryRoutes.status(id), body);
    expect([first.statusCode, again.statusCode]).toEqual([200, 200]);
    expect(saved(logged, 'delivery.status')).toHaveLength(1);
    const stale = await d.tung.call.send('POST', deliveryRoutes.status(id), {
      ...body,
      status: 'waiting',
    });
    expect(stale.statusCode).toBe(409);
    expect(deliveryDocSchema.parse(stale.json<{ current: unknown }>().current).record.status).toBe(
      'left',
    );
  });
});

describe('the office cancelled it first', () => {
  it('A request the office cancelled before Delivered was sent tells the driver so (409 with the request as it is), and nothing is delivered', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.record.id;
    await d.w.office.call.send('POST', orderRoutes.cancel(todo.order.record.id), {
      version: todo.order.v,
    });

    const reply = await d.deliver(d.tung, id, todo.request.v);

    expect(reply.statusCode).toBe(409);
    expect(deliveryDocSchema.parse(reply.json<{ current: unknown }>().current).record.state).toBe(
      'cancelled',
    );
    // the photo stays with the cancelled note: the driver was at the door
    const kept = await d.w.office.call.get(deliveryRoutes.photo(id));
    expect(deliveryPhotoReplySchema.parse(kept.json()).photos).toHaveLength(1);
    expect((await d.w.requestDoc(id)).record.state).toBe('cancelled');
  });
});

describe('Rows 7 and 17: who reads a request’s photo', () => {
  it('A delivery’s photo is read by those who may see orders and by the driver who took it, by no one else; the photo of a request not delivered is a 404', async () => {
    const d = await deliveryTenant();
    const done = await d.delivered();
    const id = done.request.record.id;
    const waiting = await d.sentTo();
    const photo = deliveryRoutes.photo(id);

    for (const reader of [d.w.office, d.w.viewer, d.tung, { call: d.w.t.rootCall }]) {
      const reply = await reader.call.get(photo);
      expect(reply.statusCode).toBe(200);
      expect(deliveryPhotoReplySchema.parse(reply.json()).photos[0].url).toContain(
        `/bucket/${await objectOf(d, id)}?`,
      );
    }
    for (const reader of [d.nam, d.w.someone]) {
      expect((await reader.call.get(photo)).statusCode).toBe(403);
    }
    expect((await d.w.t.app.inject({ method: 'GET', url: photo })).statusCode).toBe(401);
    // a request not delivered has no photo
    const open = waiting.request.record.id;
    expect((await d.w.office.call.get(deliveryRoutes.photo(open))).statusCode).toBe(404);
    expect((await d.tung.call.get(deliveryRoutes.photo(open))).statusCode).toBe(404);
    expect((await d.w.office.call.get(deliveryRoutes.photo('nope'))).statusCode).toBe(404);
    // a request that is not there
    const none = newFiledId('deliveries', DAY, newId());
    expect((await d.tung.call.get(deliveryRoutes.photo(none))).statusCode).toBe(404);
  });

  it('answers 500 naming the kind when a photo record does not parse', async () => {
    const d = await deliveryTenant();
    const done = await d.delivered();
    const id = done.request.record.id;
    await d.w.t.client.putRecord(d.w.t.keys.deliveryPhoto(id), { nothing: 'useful' });

    const reply = await d.w.office.call.get(deliveryRoutes.photo(id));

    expect(reply.statusCode).toBe(500);
    expect(reply.body).not.toContain(id);
  });
});

describe('an order’s request is shown while it waits or is delivered', () => {
  it('shows a waiting and a delivered request on its order, and none once the request is cancelled', async () => {
    const d = await deliveryTenant();
    const waiting = await d.sentTo();
    const done = await d.delivered();
    const cancelled = await d.sentTo();
    await d.w.office.call.send('POST', deliveryRoutes.cancel(cancelled.request.record.id), {
      version: cancelled.request.v,
    });

    expect((await d.w.read(DAY, waiting.order.record.id)).record.request?.id).toBe(
      waiting.request.record.id,
    );
    expect((await d.w.read(DAY, done.order.record.id)).record.request?.id).toBe(
      done.request.record.id,
    );
    expect((await d.w.read(DAY, cancelled.order.record.id)).record.request).toBeNull();
  });
});

describe('A request’s cancel', () => {
  it('A stop of the order’s write writes nothing: the request stays waiting and its order names it; the cancel pressed again cancels both and enters once', async () => {
    const f = flaky();
    const logged: ActivityEntry[] = [];
    const d = await deliveryTenant({ wrap: f.wrap, activity: logTo(logged) });
    const todo = await d.sentTo();
    const { id } = todo.request.record;
    const cancel = (version: string) =>
      d.w.office.call.send('POST', deliveryRoutes.cancel(id), { version });
    const stored = () => d.w.storedOrder(todo.order.record.id);

    f.plan.on = (key) => (key.includes('.orders.') ? 'throw' : null);
    expect((await cancel(todo.request.v)).statusCode).toBe(503);
    f.plan.on = undefined;
    expect((await d.w.requestDoc(id)).record.state).toBe('waiting');
    expect(await stored()).toMatchObject({ state: 'confirmed', request: { id } });
    expect(
      logged.filter((one) => one.action === 'delivery.cancel' && one.memo.outcome === 'saved'),
    ).toHaveLength(0);

    const again = await cancel(todo.request.v);
    expect(again.statusCode).toBe(200);
    expect((await d.w.requestDoc(id)).record.state).toBe('cancelled');
    expect(await stored()).toMatchObject({ state: 'confirmed', request: null });
    expect(
      logged.filter((one) => one.action === 'delivery.cancel' && one.memo.outcome === 'saved'),
    ).toHaveLength(1);
    // read as cancelled already: a conflict with the request as it is
    const cancelled = await d.w.requestDoc(id);
    expect((await cancel(cancelled.v)).statusCode).toBe(409);
  });

  it('A cancel pressed again after its answer was lost writes nothing and enters nothing more, whatever an order made by hand still names', async () => {
    const logged: ActivityEntry[] = [];
    const d = await deliveryTenant({ activity: logTo(logged) });
    const todo = await d.sentTo();
    const { id } = todo.request.record;
    const cancel = () =>
      d.w.office.call.send('POST', deliveryRoutes.cancel(id), { version: todo.request.v });
    expect((await cancel()).statusCode).toBe(200);
    const entries = logged.length;
    // a pair made by hand: the request cancelled, its order still naming it (no press writes one since one-save)
    await d.w.alterOrder(todo.order.record.id, { request: todo.order.record.request });

    const again = await cancel();

    expect(again.statusCode).toBe(200);
    expect(await d.w.storedOrder(todo.order.record.id)).toMatchObject({
      request: todo.order.record.request,
    });
    expect(logged).toHaveLength(entries);
  });
});

describe('a delivery’s photo past the time its company keeps photos', () => {
  const config = { name: 'Shop', colour: '#2f7d6d', languages: ['vi'], defaultLanguage: 'vi' };
  /** A delivered request whose photo is filed on `DAY`, on a clock of days the test moves. */
  async function photographed() {
    let day = vietnamAt(DAY, '12:00');
    const d = await deliveryTenant({ today: () => day });
    const done = await d.delivered();
    const read = async (on: string, time = '12:00') => {
      day = vietnamAt(on, time);
      const reply = await d.w.office.call.get(deliveryRoutes.photo(done.request.record.id));
      expect(reply.statusCode).toBe(200);
      return deliveryPhotoReplySchema.parse(reply.json()).photos[0];
    };
    return { d, read };
  }

  it('is answered with its address whatever its age where the company chose no time', async () => {
    const { d, read } = await photographed();
    await putPart(d.w.t.client, d.w.t.id, 'config', config);

    const photo = await read('2040-01-01');

    expect(photo.url).toContain(`/delivery/${DAY}/`);
    expect(photo).not.toHaveProperty('old');
  });

  it('has an address through the last day of its years and none from midnight in Vietnam after it, with who took it still said', async () => {
    const { d, read } = await photographed();
    const before = await read(DAY);
    await putPart(d.w.t.client, d.w.t.id, 'config', { ...config, photoYears: 1 });

    expect((await read('2027-10-28', '23:59')).url).toContain(`/delivery/${DAY}/`);
    const after = await read('2027-10-29', '00:00');

    expect(after).toEqual({ old: true, taken: before.taken });
  });
});

describe('Cases 6 to 11 and 13: the photo’s address', () => {
  it('only the request’s own driver is given an address to send to; the root, the office and another driver are refused with a 403 and nothing is written', async () => {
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
          url: deliveryRoutes.photoAddress(id),
          payload: PHOTO_ASK,
        })
      ).statusCode,
    ).toBe(401);
    expect((await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(id))) === null).toBe(true);
    expect((await d.ask(d.tung, id)).statusCode).toBe(200);
  });

  /** An ask that says the picture's arrival follows, and that arrival. */
  const sends = (
    d: Awaited<ReturnType<typeof deliveryTenant>>,
    id: string,
    driver = d.tung,
    photo = newId(),
  ) => ({
    photo,
    ask: () => d.ask(driver, id, { ...PHOTO_ASK, id: photo, confirm: true }),
    arrive: () => driver.call.send('POST', deliveryRoutes.photoSent(id), { id: photo }),
  });
  const photosOf = async (
    d: Awaited<ReturnType<typeof deliveryTenant>>,
    id: string,
    reader: { call: typeof d.tung.call } = d.tung,
  ) => deliveryPhotoReplySchema.parse((await reader.call.get(deliveryRoutes.photo(id))).json());

  it('a delivered request takes its own driver’s photos, each shown once it is said to have arrived, until the day is closed for them', async () => {
    const d = await deliveryTenant();
    const done = await d.delivered();
    const { id } = done.request.record;
    const late = sends(d, id);

    expect((await late.ask()).statusCode).toBe(200);
    // asked for and not arrived: nothing broken is drawn
    expect((await photosOf(d, id)).photos).toHaveLength(1);
    // nobody but its driver says it arrived, and only of a photo that was asked for
    for (const who of [d.nam, d.w.office]) {
      const refused = await who.call.send('POST', deliveryRoutes.photoSent(id), { id: late.photo });
      expect(refused.statusCode).toBe(403);
    }
    expect((await sends(d, id).arrive()).statusCode).toBe(400);
    expect((await late.arrive()).statusCode).toBe(200);
    expect((await late.arrive()).statusCode).toBe(200);
    // sent again, it stays shown
    expect((await late.ask()).statusCode).toBe(200);
    for (const reader of [d.tung, d.w.office]) {
      expect((await photosOf(d, id, reader)).photos).toHaveLength(2);
    }
    expect((await photosOf(d, id)).closed).toBeUndefined();
    expect((await d.ask(d.tung, newFiledId('deliveries', DAY, newId()))).statusCode).toBe(404);

    const day = driverDay(
      (await d.w.dueOn(DAY)).map(({ record }) => record),
      d.tung.employee.id,
    );
    const close = await d.w.office.call.send(
      'POST',
      reconciliationRoutes.close(DAY, d.tung.employee.id),
      closeRequestFor(day, day.collects ? 0 : undefined),
    );
    expect(close.statusCode).toBe(200);

    const refused = await sends(d, id).ask();
    expect(refused.statusCode).toBe(400);
    expect(refused.json<{ details: string }>().details).toBe(DAY_CLOSED);
    expect(await photosOf(d, id)).toMatchObject({ closed: true });
    // said to the driver alone
    expect((await photosOf(d, id, d.w.office)).closed).toBeUndefined();
  });

  it('a request that no longer waits holds five photos counting those already there: a sixth is refused at its ask or at its arrival, and one of the five is sent again', async () => {
    const d = await deliveryTenant();
    const done = await d.delivered();
    const { id } = done.request.record;
    const more = [1, 2, 3].map(() => sends(d, id));
    for (const one of more) {
      await one.ask();
      await one.arrive();
    }
    // two asked while there was room for one
    const fifth = sends(d, id);
    const sixth = sends(d, id);
    expect((await fifth.ask()).statusCode).toBe(200);
    expect((await sixth.ask()).statusCode).toBe(200);
    expect((await fifth.arrive()).statusCode).toBe(200);
    for (const reply of [await sixth.arrive(), await sends(d, id).ask()]) {
      expect(reply.statusCode).toBe(400);
      expect(reply.json<{ details: string }>().details).toBe(PHOTOS_FULL);
    }
    expect((await fifth.ask()).statusCode).toBe(200);
    expect((await photosOf(d, id)).photos).toHaveLength(5);
  });

  it('a photo sent with the report is shown whether or not its arrival was said first', async () => {
    const d = await deliveryTenant();
    const { request } = await d.sentTo();
    const { id } = request.record;
    const [said, unsaid] = [sends(d, id), sends(d, id)];
    // nothing was asked yet
    expect((await said.arrive()).statusCode).toBe(400);
    await said.ask();
    await said.arrive();
    await unsaid.ask();

    const reply = await d.tung.call.send('POST', deliveryRoutes.deliver(id), {
      version: request.v,
      photos: [said.photo, unsaid.photo],
    });

    expect(reply.statusCode).toBe(200);
    expect((await photosOf(d, id)).photos).toHaveLength(2);
  });

  it('a cancelled request takes its own driver’s photos after the cancel, read by the office and that driver, and changes nothing else', async () => {
    const d = await deliveryTenant();
    const { request } = await d.sentTo();
    const { id } = request.record;
    const failed = await d.tung.call.send('POST', deliveryRoutes.fail(id), {
      version: request.v,
      reason: 'Khách vắng',
    });
    expect(failed.statusCode).toBe(200);
    const before = await d.w.requestDoc(id);
    const read = async (reader: { call: typeof d.tung.call }) =>
      deliveryPhotoReplySchema.parse((await reader.call.get(deliveryRoutes.photo(id))).json());
    // none sent yet: an empty answer, no failure
    expect(await read(d.tung)).toEqual({ photos: [] });

    // another driver and the office send none
    expect((await d.ask(d.nam, id)).statusCode).toBe(403);
    expect((await d.ask(d.w.office, id)).statusCode).toBe(403);
    expect((await d.ask(d.tung, id)).statusCode).toBe(200);
    expect((await d.ask(d.tung, id)).statusCode).toBe(200);

    for (const reader of [d.w.office, d.tung]) expect((await read(reader)).photos).toHaveLength(2);
    expect((await d.nam.call.get(deliveryRoutes.photo(id))).statusCode).toBe(403);
    expect(await d.w.requestDoc(id)).toEqual(before);
  });

  it('Cases 9, 10 and 11: the address is for one object named by the back end, signs the type and the exact length, lives five minutes and is the same on a second ask; a picture that is not a JPEG, a length of none or over 200 KB, or a body with more is a 400', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.record.id;

    const photoId = newId();
    const first = await d.ask(d.tung, id, { type: 'image/jpeg', bytes: 1234, id: photoId });
    const again = await d.ask(d.tung, id, { type: 'image/jpeg', bytes: 1234, id: photoId });

    expect(first.statusCode).toBe(200);
    const url = photoAddressReplySchema.parse(first.json()).url;
    const name = await objectOf(d, id);
    expect(new URL(url).pathname).toBe(`/bucket/${name}`);
    // <env>/<tenant-code>/<type-of-photo>/<date>/<photo-name>.<ext>, the day in Vietnam on the BFF's clock
    expect(name).toMatch(new RegExp(`^local/${d.w.t.code}/delivery/${DAY}/[0-9A-Z]{26}\\.jpg$`));
    expect(name).not.toContain(d.w.t.id);
    expect(name).not.toContain(id);
    expect(queryOf(url).get('X-Amz-Expires')).toBe('300');
    expect(queryOf(url).get('X-Amz-SignedHeaders')).toBe('content-length;content-type;host');
    // the same name again; the signature differs only with the clock
    expect(new URL(photoAddressReplySchema.parse(again.json()).url).pathname).toBe(
      `/bucket/${name}`,
    );
    const other = await d.ask(d.tung, id, { type: 'image/jpeg', bytes: 1235, id: photoId });
    expect(
      queryOf(photoAddressReplySchema.parse(other.json()).url).get('X-Amz-Signature'),
    ).not.toBe(queryOf(url).get('X-Amz-Signature'));
    // a retry with the photo's id keeps the object, the photo's id and the one entry
    expect((await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(id)))?.data).toEqual({
      photos: [{ name, photo: photoId }],
    });
    expect(name.split('/').pop()).toBe(`${photoId}.jpg`);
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

  it('a read address goes to those who may read the request, only once it is delivered, and lives five minutes', async () => {
    const d = await deliveryTenant();
    const done = await d.delivered();
    const id = done.request.record.id;
    const waiting = await d.sentTo();

    const reply = await d.w.office.call.get(deliveryRoutes.photo(id));
    const url = deliveryPhotoReplySchema.parse(reply.json()).photos[0].url!;

    expect(queryOf(url).get('X-Amz-Expires')).toBe('300');
    expect(queryOf(url).get('X-Amz-SignedHeaders')).toBe('host');
    expect((await d.nam.call.get(deliveryRoutes.photo(id))).statusCode).toBe(403);
    expect(
      (await d.w.office.call.get(deliveryRoutes.photo(waiting.request.record.id))).statusCode,
    ).toBe(404);
  });

  it('with no photo store set, asking an address is a 503 and nothing is written, so no driver can deliver (the delivered mark is a 400), a read address is a 503 and every other route runs', async () => {
    const d = await deliveryTenant({ photoStore: null });
    const todo = await d.sentTo();
    const id = todo.request.record.id;

    expect((await d.ask(d.tung, id)).statusCode).toBe(503);
    expect((await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(id))) === null).toBe(true);
    expect((await d.w.requestDoc(id, d.tung.call)).record.state).toBe('waiting');
    expect(await d.w.shownOn(DAY)).toHaveLength(1);
    // no address could be asked for, so the photo is missing and delivering is refused: no driver can deliver
    expect((await d.deliver(d.tung, id, todo.request.v, false)).statusCode).toBe(400);
    // a delivered request's photo reads as none address: the record is there, the store is not
    await d.w.t.client.putRecord(d.w.t.keys.deliveryPhoto(id), { name: 'old/object.jpg' }, null);
    expect((await d.deliver(d.tung, id, todo.request.v, false)).statusCode).toBe(200);
    expect((await d.w.office.call.get(deliveryRoutes.photo(id))).statusCode).toBe(503);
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
    const request = await w.requestDoc(sent.record.request!.id, driver.call);
    const send = async () => {
      await driver.call.send('POST', deliveryRoutes.photoAddress(request.record.id), PHOTO_ASK);
      const reply = await driver.call.send('POST', deliveryRoutes.deliver(request.record.id), {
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
    const order = await d.w.read(DAY, d.sent.record.id);
    expect(order.record.customer.extra).toEqual({});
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
    const request = await w.requestDoc(sent.record.request!.id, driver.call);
    await driver.call.send('POST', deliveryRoutes.photoAddress(request.record.id), PHOTO_ASK);
    const reply = await driver.call.send('POST', deliveryRoutes.deliver(request.record.id), {
      version: request.v,
    });
    expect(savedDeliverySchema.parse(reply.json()).record.customer.extra).toEqual({
      phone: '0901 111 222',
      address: '12 Lê Lợi',
    });
  });
});

describe('Several photos to a delivery note', () => {
  /** The ids the link of a delivery holds, in order. */
  async function linked(d: Awaited<ReturnType<typeof deliveryTenant>>, id: string) {
    const link = await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(id));
    return (link?.data as { photos: { photo: string }[] }).photos.map(({ photo }) => photo);
  }
  const deliverNamed = (
    d: Awaited<ReturnType<typeof deliveryTenant>>,
    id: string,
    version: string,
    photos?: string[],
  ) => d.tung.call.send('POST', deliveryRoutes.deliver(id), { version, photos });

  it('delivers with the photos named, kept in the order named, the others left out; the office and the driver read them in that order', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.record.id;
    const ids = [newId(), newId(), newId()];
    for (const photoId of ids)
      expect((await d.ask(d.tung, id, { ...PHOTO_ASK, id: photoId })).statusCode).toBe(200);

    const reply = await deliverNamed(d, id, todo.request.v, [ids[2], ids[0]]);

    expect(reply.statusCode).toBe(200);
    expect(await linked(d, id)).toEqual([ids[2], ids[0]]);
    for (const reader of [d.w.office, d.tung]) {
      const read = deliveryPhotoReplySchema.parse(
        (await reader.call.get(deliveryRoutes.photo(id))).json(),
      );
      expect(read.photos).toHaveLength(2);
      expect(read.photos[0].url).toContain(`${ids[2]}.jpg`);
      expect(read.photos[1].url).toContain(`${ids[0]}.jpg`);
    }
    // a stale resend naming a photo the delivery let go is refused, and the link stays as it was
    const again = await deliverNamed(d, id, todo.request.v, [ids[1]]);
    expect(again.statusCode).toBe(400);
    // one naming the photos kept leaves the link as it is
    const resent = await deliverNamed(d, id, todo.request.v, [ids[2], ids[0]]);
    expect(resent.statusCode).toBeLessThan(500);
    expect(await linked(d, id)).toEqual([ids[2], ids[0]]);
  });

  it('refuses another driver’s deliver naming photos before the photo list is touched, and the delivery’s own driver still delivers', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.record.id;
    const ids = [newId(), newId()];
    for (const photoId of ids)
      expect((await d.ask(d.tung, id, { ...PHOTO_ASK, id: photoId })).statusCode).toBe(200);
    const before = await linked(d, id);

    const refused = await d.nam.call.send('POST', deliveryRoutes.deliver(id), {
      version: todo.request.v,
      photos: [ids[1]],
    });

    expect(refused.statusCode).toBe(403);
    expect(await linked(d, id)).toEqual(before);
    expect((await deliverNamed(d, id, todo.request.v, ids)).statusCode).toBe(200);
    expect(await linked(d, id)).toEqual(ids);
  });

  it('refuses the deliver of a request moved to another driver after the first look, inside the act too, and delivers nothing', async () => {
    const f = flaky();
    const d = await deliveryTenant({ wrap: f.wrap });
    const todo = await d.sentTo();
    const id = todo.request.record.id;
    await d.ask(d.tung, id);
    const closed = d.w.t.keys.closedDays(DAY);
    let moved = false;
    f.plan.beforeTags = async (names) => {
      if (moved || !names.includes(closed)) return;
      moved = true;
      const key = d.w.t.keys.deliveries(DAY);
      const held = (await d.w.t.client.getRecord(key))!;
      const list = held.data as {
        records: { v: string; record: { id: string; driver: { id: string } } }[];
      };
      const first = list.records.find(({ record }) => record.id === id)!;
      first.v = newVersion();
      first.record.driver = { ...first.record.driver, id: d.nam.employee.id };
      await d.w.t.client.putRecord(key, list, held.tag);
    };

    const refused = await d.tung.call.send('POST', deliveryRoutes.deliver(id), {
      version: todo.request.v,
    });
    f.plan.beforeTags = undefined;

    expect(moved).toBe(true);
    expect(refused.statusCode).toBe(403);
    expect((await d.w.requestDoc(id)).record.state).toBe('waiting');
  });

  it('keeps the last five asked where the delivery names none, and a send pressed again overwrites a photo, never a second copy', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.record.id;
    const ids = Array.from({ length: 7 }, () => newId());
    for (const photoId of ids) await d.ask(d.tung, id, { ...PHOTO_ASK, id: photoId });
    await d.ask(d.tung, id, { ...PHOTO_ASK, id: ids[6] });
    expect(await linked(d, id)).toHaveLength(7);

    expect((await deliverNamed(d, id, todo.request.v)).statusCode).toBe(200);

    expect(await linked(d, id)).toEqual(ids.slice(2));
  });

  it('refuses a photo named that was never asked for, more than five, one twice, and a request that asked none, delivering nothing', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.record.id;
    const ids = Array.from({ length: 6 }, () => newId());
    expect((await deliverNamed(d, id, todo.request.v, [ids[0]])).statusCode).toBe(400);
    for (const photoId of ids) await d.ask(d.tung, id, { ...PHOTO_ASK, id: photoId });
    for (const photos of [[newId()], ids, [ids[0], ids[0]], []]) {
      const refused = await deliverNamed(d, id, todo.request.v, photos);
      expect(refused.statusCode).toBe(400);
    }
    const refused = await deliverNamed(d, id, todo.request.v, [newId()]);
    expect(refused.json<{ details: string }>().details).toContain('photo');
    expect(await linked(d, id)).toHaveLength(6);
    expect((await d.w.office.call.get(deliveryRoutes.photo(id))).statusCode).toBe(404);
  });

  it('asks at most 20 addresses before delivery (a 400 past it), and refuses a photo id another delivery holds (a 409)', async () => {
    const d = await deliveryTenant();
    const one = (await d.sentTo()).request.record.id;
    const two = (await d.sentTo()).request.record.id;
    const first = newId();
    await d.ask(d.tung, one, { ...PHOTO_ASK, id: first });
    for (let at = 1; at < 20; at++) await d.ask(d.tung, one, PHOTO_ASK);
    const past = await d.ask(d.tung, one, PHOTO_ASK);
    expect(past.statusCode).toBe(400);
    expect(past.json<{ details: string }>().details).toBe('photo: too many');
    expect((await d.ask(d.tung, one, { ...PHOTO_ASK, id: first })).statusCode).toBe(200);
    expect((await d.ask(d.tung, two, { ...PHOTO_ASK, id: first })).statusCode).toBe(409);
    expect((await d.ask(d.tung, one, { ...PHOTO_ASK, id: 'nope' })).statusCode).toBe(400);
  });
});

describe('A delivery’s photo is filed with its own record', () => {
  /** The record the delivery's link names. */
  async function recordOf(d: Awaited<ReturnType<typeof deliveryTenant>>, id: string) {
    const link = await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(id));
    const photo = (link?.data as { photos: { photo: string }[] }).photos.at(-1)!.photo;
    const stored = await d.w.t.client.getRecord(d.w.t.keys.photo(photo));
    return storedPhotoRecordSchema.parse(stored?.data);
  }

  it('names the object by the environment, the company’s code, the kind, the day and the photo’s own id, and the record says who took it, when and which request, as the session knows the person', async () => {
    const d = await deliveryTenant({ envName: 'ridge' });
    const todo = await d.sentTo();
    const id = todo.request.record.id;
    const takenAt = Date.UTC(2026, 9, 28, 3, 42);

    const reply = await d.ask(d.tung, id, { ...PHOTO_ASK, takenAt });

    expect(reply.statusCode).toBe(200);
    const record = await recordOf(d, id);
    expect(record).toMatchObject({
      kind: 'delivery',
      of: { kind: 'deliveries', id },
      type: 'image/jpeg',
      bytes: PHOTO_ASK.bytes,
      by: { id: d.tung.employee.id, code: 'DRV-S', name: d.tung.employee.name },
      takenAt,
      receivedAt: d.w.t.time.now(),
    });
    expect(record.key).toBe(`ridge/${d.w.t.code}/delivery/${DAY}/${record.id}.jpg`);
    expect(new URL(photoAddressReplySchema.parse(reply.json()).url).pathname).toBe(
      `/bucket/${record.key}`,
    );
    // the record is the company's own, none of it is in the answer or the day's list
    expect(JSON.stringify(reply.json())).not.toContain(d.tung.employee.name);
    expect(
      JSON.stringify((await d.w.t.client.getRecord(d.w.t.keys.deliveries(DAY)))?.data),
    ).not.toContain(record.id);
  });

  it('takes the back end’s time where the page sent none, and refuses a time that is no whole number', async () => {
    const d = await deliveryTenant();
    const id = (await d.sentTo()).request.record.id;

    expect((await d.ask(d.tung, id, { ...PHOTO_ASK, takenAt: 'now' })).statusCode).toBe(400);
    expect((await d.ask(d.tung, id, { ...PHOTO_ASK, takenAt: -5 })).statusCode).toBe(400);
    expect((await d.ask(d.tung, id)).statusCode).toBe(200);

    const record = await recordOf(d, id);
    expect(record.takenAt).toBe(d.w.t.time.now());
    expect(record.receivedAt).toBe(d.w.t.time.now());
  });

  it('keeps a time the page gives only within a day before and five minutes after the back end’s own, else files the back end’s time', async () => {
    const d = await deliveryTenant();
    const id = (await d.sentTo()).request.record.id;
    const now = d.w.t.time.now();
    const takenOf = async (takenAt: number) => {
      expect((await d.ask(d.tung, id, { ...PHOTO_ASK, takenAt })).statusCode).toBe(200);
      return (await recordOf(d, id)).takenAt;
    };
    expect(await takenOf(now - DAY_MS)).toBe(now - DAY_MS);
    expect(await takenOf(now - DAY_MS - 1)).toBe(now);
    expect(await takenOf(1)).toBe(now);
    expect(await takenOf(now + 5 * 60_000)).toBe(now + 5 * 60_000);
    expect(await takenOf(now + 5 * 60_000 + 1)).toBe(now);
    expect(await takenOf(now - 1000)).toBe(now - 1000);
  });

  it('keeps the photo’s id and name on a retry, on another day too, and files a new photo under the day it is first asked', async () => {
    const d = await deliveryTenant();
    const id = (await d.sentTo()).request.record.id;
    const t0 = d.w.t.time.now();
    const photoId = newId();
    await d.ask(d.tung, id, { ...PHOTO_ASK, id: photoId, takenAt: t0 - 1 });
    const first = await recordOf(d, id);

    await d.ask(d.tung, id, { ...PHOTO_ASK, id: photoId, bytes: 77, takenAt: t0 - 2 });
    const retried = await recordOf(d, id);
    expect(retried.id).toBe(first.id);
    expect(retried).toMatchObject({ key: first.key, bytes: 77, takenAt: t0 - 2 });

    d.w.t.time.advance(DAY_MS);
    expect((await d.ask(d.tung, id, { ...PHOTO_ASK, takenAt: t0 })).statusCode).toBe(200);
    const next = await recordOf(d, id);
    expect(next.id).not.toBe(first.id);
    expect(next.key).toContain('/2026-10-29/');
    // the same id on the new day overwrites that photo in its place, under the name it was first filed by
    await d.ask(d.tung, id, { ...PHOTO_ASK, id: photoId });
    expect((await recordOf(d, id)).id).toBe(next.id);
    const link = await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(id));
    const entries = (link?.data as { photos: { name: string; photo: string }[] }).photos;
    expect(entries.map(({ photo }) => photo)).toEqual([photoId, next.id]);
    expect(entries[0].name).toBe(first.key);
    expect(entries[0].name).not.toContain('/2026-10-29/');
  });

  it('keeps the name of a photo that arrived, asked again the next day, so that it stays shown while it is sent again', async () => {
    const d = await deliveryTenant();
    const id = (await d.sentTo()).request.record.id;
    const photoId = newId();
    const ask = () => d.ask(d.tung, id, { ...PHOTO_ASK, id: photoId, confirm: true });
    await ask();
    await d.tung.call.send('POST', deliveryRoutes.photoSent(id), { id: photoId });
    const first = await objectOf(d, id);

    d.w.t.time.advance(DAY_MS);
    expect((await ask()).statusCode).toBe(200);

    expect(await objectOf(d, id)).toBe(first);
    const stored = await d.w.t.client.getRecord(d.w.t.keys.photo(photoId));
    expect(stored?.data).toMatchObject({ key: first });
  });

  it('files by the day in Vietnam: a photo sent at 01:00 there is that day’s, though it is the day before in UTC', async () => {
    // 18:00 UTC on the 27th is 01:00 on the 28th in Vietnam
    const at = Date.UTC(2026, 9, 27, 18, 0);
    const d = await deliveryTenant({ today: () => at });
    const id = (await d.sentTo()).request.record.id;
    await d.ask(d.tung, id);
    expect((await recordOf(d, id)).key).toContain('/2026-10-28/');
  });

  it('reads who took the photo and when to the office and the driver, with no place where the photo has none, and a link from before the record reads with none', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.record.id;
    const takenAt = Date.UTC(2026, 9, 28, 3, 42);
    await d.ask(d.tung, id, { ...PHOTO_ASK, takenAt });
    expect((await d.deliver(d.tung, id, todo.request.v, false)).statusCode).toBe(200);

    for (const reader of [d.w.office, d.tung]) {
      const read = deliveryPhotoReplySchema.parse(
        (await reader.call.get(deliveryRoutes.photo(id))).json(),
      ).photos[0];
      expect(read.taken).toEqual({ by: d.tung.employee.name, at: takenAt, source: 'file' });
    }

    // a photo sent before the record existed: the link names the object alone
    const old = await d.delivered();
    const oldId = old.request.record.id;
    await d.w.t.client.putRecord(
      d.w.t.keys.deliveryPhoto(oldId),
      { name: 'company/old.jpg' },
      (await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(oldId)))!.tag,
    );
    const plain = deliveryPhotoReplySchema.parse(
      (await d.w.office.call.get(deliveryRoutes.photo(oldId))).json(),
    ).photos[0];
    expect(plain.taken).toBeUndefined();
    expect(plain.url).toContain('/bucket/company/old.jpg?');
  });

  it('keeps how the photo was made and where, or why there is no place, in the record, and reads its point alone to the office and the driver', async () => {
    const d = await deliveryTenant();
    const todo = await d.sentTo();
    const id = todo.request.record.id;
    const place = { lat: 10.7769, lng: 106.7009, accuracy: 18.5, at: Date.UTC(2026, 9, 28, 3, 42) };

    const photoId = newId();
    const placeWords = '12 Nguyễn Huệ, Bến Nghé, Quận 1';
    const reply = await d.ask(d.tung, id, {
      ...PHOTO_ASK,
      id: photoId,
      source: 'camera',
      place,
      placeWords,
    });
    expect(reply.statusCode).toBe(200);
    expect(await recordOf(d, id)).toMatchObject({ source: 'camera', place, placeWords });
    expect(JSON.stringify(reply.json())).not.toContain('Nguyễn');
    expect(JSON.stringify(reply.json())).not.toContain('10.7769');

    // a retry with the place refused replaces the record's place with why
    await d.ask(d.tung, id, { ...PHOTO_ASK, id: photoId, source: 'file', placeMissing: 'denied' });
    const retried = await recordOf(d, id);
    expect(retried).toMatchObject({ source: 'file', placeMissing: 'denied' });
    expect(retried.place).toBeUndefined();

    await d.ask(d.tung, id, { ...PHOTO_ASK, id: photoId, source: 'camera', place });
    expect((await d.deliver(d.tung, id, todo.request.v, false)).statusCode).toBe(200);
    for (const reader of [d.w.office, d.tung]) {
      const read = (await reader.call.get(deliveryRoutes.photo(id))).body;
      // the two numbers: not how far off the fix was, its clock, the words or why there is none
      expect((JSON.parse(read) as { photos: { taken: object }[] }).photos[0].taken).toStrictEqual({
        by: d.tung.employee.name,
        at: expect.any(Number) as number,
        source: 'camera',
        place: { lat: 10.7769, lng: 106.7009 },
      });
    }
    // another driver reads none of it, as before
    expect((await d.nam.call.get(deliveryRoutes.photo(id))).statusCode).toBe(403);
  });

  it('refuses a place out of range, a place beside why there is none, and a source or reason that is no word of the lists', async () => {
    const d = await deliveryTenant();
    const id = (await d.sentTo()).request.record.id;
    const place = { lat: 10, lng: 106, accuracy: 5, at: 1 };
    for (const bad of [
      { place: { ...place, lat: 90.5 } },
      { place: { ...place, lat: -91 } },
      { place: { ...place, lng: 180.1 } },
      { place: { ...place, lng: -181 } },
      { place: { ...place, accuracy: -1 } },
      { place: { ...place, accuracy: 100_001 } },
      { place: { ...place, at: 'now' } },
      { place: { ...place, altitude: 3 } },
      { place, placeMissing: 'denied' },
      { placeMissing: 'later' },
      { source: 'gallery' },
    ])
      expect(
        (await d.ask(d.tung, id, { ...PHOTO_ASK, ...bad })).statusCode,
        JSON.stringify(bad),
      ).toBe(400);
    expect(await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(id))).toBeNull();
    // the edges are in
    for (const edge of [
      { lat: -90, lng: -180, accuracy: 0, at: 0 },
      { lat: 90, lng: 180, accuracy: 100_000, at: 0 },
    ])
      expect((await d.ask(d.tung, id, { ...PHOTO_ASK, place: edge })).statusCode).toBe(200);
  });

  it('is asked for by the request’s own driver alone, and a refused ask writes no record', async () => {
    const d = await deliveryTenant();
    const id = (await d.sentTo()).request.record.id;

    expect((await d.ask(d.nam, id)).statusCode).toBe(403);
    expect(await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(id))).toBeNull();
  });
});

describe('A driver who takes the goods first', () => {
  const FIRST_LINE = { ...DEFAULT_LINE, left: { ...DEFAULT_LINE.left!, first: true as const } };
  async function taking() {
    const d = await deliveryTenant();
    await putPart(d.w.t.client, d.w.t.id, 'line', FIRST_LINE);
    const todo = await d.sentTo();
    const id = todo.request.record.id;
    const report = (way: 'deliver' | 'fail', version: string, photos?: string[], driver = d.tung) =>
      driver.call.send('POST', deliveryRoutes[way](id), {
        version,
        photos,
        ...(way === 'fail' ? { reason: 'Khách vắng' } : {}),
      });
    const take = async () => {
      const { v } = await d.w.requestDoc(id);
      const reply = await d.tung.call.send('POST', deliveryRoutes.status(id), {
        version: v,
        status: 'left',
      });
      expect(reply.statusCode).toBe(200);
      return (await d.w.requestDoc(id)).v;
    };
    const asked = async (driver = d.tung) => {
      const photo = newId();
      expect((await d.ask(driver, id, { ...PHOTO_ASK, id: photo })).statusCode).toBe(200);
      return photo;
    };
    const shown = async () =>
      (await d.w.t.client.getRecord(d.w.t.keys.deliveryPhoto(id)))!.data as {
        photos: { photo: string }[];
      };
    return { d, id, todo, report, take, asked, shown };
  }

  it.each(['deliver', 'fail'] as const)(
    'refuses "%s" with the note as it is until the goods are taken, then takes it, pressed again too',
    async (way) => {
      const { d, id, todo, report, take, asked } = await taking();
      const photos = [await asked()];
      const early = await report(way, todo.request.v, photos);
      expect(early.statusCode).toBe(409);
      expect(early.json()).toMatchObject({ current: { record: { id, state: 'waiting' } } });
      expect((await d.w.requestDoc(id)).v).toBe(todo.request.v);
      const version = await take();
      expect((await report(way, version, photos)).statusCode).toBe(200);
      expect((await d.w.requestDoc(id)).record.state).toBe(
        way === 'deliver' ? 'delivered' : 'cancelled',
      );
      // the answer lost, the press sent again
      expect((await report(way, version, photos)).statusCode).toBe(200);
    },
  );

  it('keeps the photos "could not deliver" names, one removed after a refused report no longer shown', async () => {
    const { todo, report, take, asked, shown } = await taking();
    const [kept, removed] = [await asked(), await asked()];
    expect((await report('fail', todo.request.v, [kept, removed])).statusCode).toBe(409);
    const version = await take();
    expect((await report('fail', version, [newId()])).statusCode).toBe(400);
    expect((await report('fail', version, [kept])).statusCode).toBe(200);
    expect((await shown()).photos.map(({ photo }) => photo)).toEqual([kept]);
  });

  it('shows a second driver’s report none of the first one’s photos, and refuses another’s before touching them', async () => {
    const { d, id, report, take, asked, shown } = await taking();
    const first = await asked();
    const version = await take();
    expect((await report('fail', version, [], d.nam)).statusCode).toBe(403);
    // a page of before names none
    expect((await report('fail', version, undefined, d.nam)).statusCode).toBe(403);
    expect((await shown()).photos.map(({ photo }) => photo)).toEqual([first]);
    expect((await report('fail', version, [])).statusCode).toBe(200);
    expect((await shown()).photos).toEqual([]);
    expect((await d.w.requestDoc(id)).record.state).toBe('cancelled');
  });
});
