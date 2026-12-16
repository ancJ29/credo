import {
  newFiledId,
  type ActivityEntry,
  copyRoute,
  dayCopy,
  CStorageError,
  type CStorageClient,
  deliveryRoutes,
  documentNumberingSchema,
  type OrderDoc,
  orderRoutes,
  ROUTES,
  savedDeliverySchema,
  storedDeliveriesSchema,
  storedOrdersSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId, newVersion } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { putInList } from '../../tests/lists';
import { DAY, logTo, ordersTenant } from '../../tests/orders';
import { personCalls } from '../../tests/staff';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const UNKNOWN = newId();

/** A client that fails or moves a chosen write, once armed. */
function flaky() {
  const plan: {
    failOn?: (
      key: string,
      data: unknown,
      ifTag?: string | null,
    ) => 'throw' | 'lost' | 'moved' | 'bump' | 'bump-then-throw' | null;
    /** Once a write has thrown, every read fails too. */
    readsFailAfterThrow?: boolean;
  } = {};
  let down = false;
  const wrap = (client: CStorageClient): CStorageClient => ({
    ...client,
    async getRecord(key) {
      if (down) throw new CStorageError(503, 'down');
      return await client.getRecord(key);
    },
    async putRecord(key, data, ifTag) {
      const what = plan.failOn?.(key, data, ifTag) ?? null;
      if (what === 'throw') {
        down = plan.readsFailAfterThrow ?? false;
        throw new CStorageError(503, 'down');
      }
      if (what === 'moved') return 'moved';
      if (what === 'bump' || what === 'bump-then-throw') {
        const current = (await client.getRecord(key))!.data;
        // The numbering moves by a request given elsewhere; a day of orders by a save of each.
        const numbering = documentNumberingSchema.safeParse(current);
        await client.putRecord(
          key,
          numbering.success
            ? { ...numbering.data, requests: numbering.data.requests + 1 }
            : {
                records: storedOrdersSchema.parse(current).records.map(({ record }) => ({
                  v: newVersion(),
                  record: { ...record, extra: { bumped: true } },
                })),
              },
        );
      }
      if (what === 'bump-then-throw')
        throw new CStorageError(null, 'c-storage did not answer a put');
      const saved = await client.putRecord(key, data, ifTag);
      if (what === 'lost') throw new CStorageError(null, 'c-storage did not answer a put');
      return saved;
    },
    async putRecords(writes) {
      const hit = writes
        .map(({ key, data, ifTag }) => ({ key, what: plan.failOn?.(key, data, ifTag) ?? null }))
        .find(({ what }) => what);
      if (hit?.what === 'throw') {
        down = plan.readsFailAfterThrow ?? false;
        throw new CStorageError(503, 'down');
      }
      if (hit?.what === 'moved') return 'moved';
      if (hit?.what === 'bump' || hit?.what === 'bump-then-throw') {
        // A save of each order of the day, as another person's: the call's tags are then stale.
        const current = (await client.getRecord(hit.key))!.data;
        await client.putRecord(hit.key, {
          records: storedOrdersSchema.parse(current).records.map(({ record }) => ({
            v: newVersion(),
            record: { ...record, extra: { bumped: true } },
          })),
        });
      }
      if (hit?.what === 'bump-then-throw')
        throw new CStorageError(null, 'c-storage did not answer a put');
      const saved = await client.putRecords(writes);
      if (hit?.what === 'lost') throw new CStorageError(null, 'c-storage did not answer a put');
      return saved;
    },
  });
  return { plan, wrap };
}

describe('Row 22: every route answers 401 unsigned and 403 without its permission', () => {
  it('answers 401 to every route with no handle, and 403 to a person who holds none of the permissions', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();
    const sent = await w.confirmed(await w.made());
    const request = sent.record.request!;
    const routes: ['GET' | 'POST' | 'PUT', string][] = [
      ['POST', ROUTES.orders],
      ['PUT', orderRoutes.one(draft.record.id)],
      ['POST', orderRoutes.confirm(draft.record.id)],
      ['POST', orderRoutes.send(draft.record.id)],
      ['POST', orderRoutes.cancel(draft.record.id)],
      ['POST', deliveryRoutes.cancel(request.id)],
      ['POST', deliveryRoutes.deliver(request.id)],
      ['GET', deliveryRoutes.photo(request.id)],
    ];

    const unsigned = await Promise.all(
      routes.map(([method, url]) =>
        w.t.app.inject({ method, url, payload: method === 'GET' ? undefined : {} }),
      ),
    );
    const refused = await Promise.all(
      routes.map(([method, url]) =>
        method === 'GET' ? w.someone.call.get(url) : w.someone.call.send(method, url, {}),
      ),
    );

    expect(unsigned.map((reply) => reply.statusCode)).toEqual(routes.map(() => 401));
    expect(refused.map((reply) => reply.statusCode)).toEqual(routes.map(() => 403));
  });
});

describe('Rows 15 and 16: a day’s orders and its requests are one record each', () => {
  it('keeps an order in its day’s list, a request in its own day’s, and the numbering in its own record', async () => {
    const w = await ordersTenant(cs);
    const sent = await w.confirmed(await w.made());

    const orders = await w.t.client.getRecord(w.t.keys.orders(DAY));
    const day = await w.t.client.getRecord(w.t.keys.deliveries(DAY));
    const numbering = await w.t.client.getRecord(w.t.keys.documentNumbering);

    expect(orders!.data).toEqual({ records: [{ v: sent.v, record: sent.record }] });
    expect(day!.data).toMatchObject({ records: [{ record: { number: 'GH-00001' } }] });
    expect(documentNumberingSchema.parse(numbering!.data)).toMatchObject({
      orders: 1,
      requests: 1,
    });
  });

  it('answers 500 to a day’s orders and requests, and to an act on one, when the record does not parse, naming the kind and never the key', async () => {
    const w = await ordersTenant(cs);
    const sent = await w.confirmed(await w.made());
    const bad = newId();
    await w.t.client.putRecord(w.t.keys.orders(DAY), { records: [{ id: bad }] });
    await w.t.client.putRecord(w.t.keys.deliveries(DAY), { records: [{ id: bad }] });
    const broken = await Promise.all([
      w.office.call.get(copyRoute(dayCopy('orders', DAY))),
      w.office.call.get(copyRoute(dayCopy('deliveries', DAY))),
      w.office.call.send('POST', orderRoutes.cancel(sent.record.id), { version: sent.v }),
    ]);

    expect(broken.map((reply) => reply.statusCode)).toEqual([500, 500, 500]);
    expect(broken.map((reply) => reply.body).join('')).not.toContain(bad);
  });
});

describe('Rows 17 and 23: a save names ids and quantities, and a day is a real one', () => {
  it('refuses a total over 10^15, a quantity over 100,000, more than 50 lines, a day that is no day and a key it does not know, 400', async () => {
    const w = await ordersTenant(cs);
    const send = (over: object) => w.office.call.send('POST', ROUTES.orders, w.body(over));
    const many = Array.from({ length: 51 }, () => ({ productId: newId(), quantity: 1 }));

    const replies = await Promise.all([
      send({ lines: [{ productId: w.ids.sand, quantity: 100_001 }] }),
      send({ lines: many }),
      send({ day: '2026-02-30' }),
      send({ day: '28/10/2026' }),
      send({ unknown: true }),
      send({ lines: [] }),
    ]);

    expect(replies.map((reply) => reply.statusCode)).toEqual([400, 400, 400, 400, 400, 400]);
  });

  it('refuses a total past 10^15, 400', async () => {
    const w = await ordersTenant(cs);
    await putInList(w.t.client, w.t.id, 'products', {
      id: w.ids.sand,
      code: 'VT-2',
      name: 'Cát xây',
      unit: 'm³',
      price: 10 ** 12,
      stocked: true,
      extra: {},
    });

    const reply = await w.office.call.send(
      'POST',
      ROUTES.orders,
      w.body({ lines: [{ productId: w.ids.sand, quantity: 100_000 }] }),
    );
    const edge = await w.office.call.send(
      'POST',
      ROUTES.orders,
      w.body({ lines: [{ productId: w.ids.sand, quantity: 1000 }] }),
    );

    expect(reply.statusCode).toBe(400);
    expect(edge.statusCode).toBe(201);
  });

  it('refuses a save with no version, or one that names a day (the order’s is its id’s), 400', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();
    const url = orderRoutes.one(draft.record.id);

    const replies = await Promise.all([
      w.office.call.send('PUT', url, w.resaveBody()),
      w.office.call.send('PUT', url, { ...w.resaveBody(), day: '2026-10-29', version: draft.v }),
      w.office.call.send('POST', orderRoutes.confirm(draft.record.id), {}),
      w.office.call.send('POST', orderRoutes.cancel(draft.record.id), {}),
      w.office.call.send('POST', deliveryRoutes.cancel(UNKNOWN), {}),
    ]);

    expect(replies.map((reply) => reply.statusCode)).toEqual([400, 400, 400, 400, 400]);
  });

  it('answers 404 to an order or a request that is not there, or named by something that is no order’s id or no day', async () => {
    const w = await ordersTenant(cs);
    const version = { version: newVersion() };

    const replies = await Promise.all([
      w.office.call.send('POST', orderRoutes.cancel(UNKNOWN), version),
      w.office.call.send('POST', orderRoutes.cancel('not-an-id'), version),
      w.office.call.send('POST', orderRoutes.send(UNKNOWN), {
        ...version,
        id: newFiledId('deliveries', DAY, UNKNOWN),
        driverId: w.driverOne.employee.id,
        day: DAY,
      }),
      w.office.call.send('PUT', orderRoutes.one(UNKNOWN), { ...w.resaveBody(), ...version }),
      w.office.call.send('POST', orderRoutes.cancel(newFiledId('orders', DAY, UNKNOWN)), version),
      w.office.call.send(
        'POST',
        deliveryRoutes.cancel(newFiledId('deliveries', DAY, UNKNOWN)),
        version,
      ),
      w.office.call.send(
        'POST',
        deliveryRoutes.cancel(newFiledId('orders', DAY, UNKNOWN)),
        version,
      ),
      w.office.call.send('POST', deliveryRoutes.cancel('not-an-id'), version),
    ]);

    expect(replies.map((reply) => reply.statusCode)).toEqual(Array(8).fill(404));
  });
});

describe('Row 18: a number is raised over its tag before its record is written', () => {
  it('reads the numbering again when it moved and gives the next number, and gives up with 503 after three tries, writing no order', async () => {
    const f = flaky();
    const w = await ordersTenant(cs, { wrap: f.wrap });
    await w.made();
    let bumps = 0;
    f.plan.failOn = (key, _data, ifTag) =>
      key.endsWith('document-numbering') && ifTag !== undefined && bumps++ < 1 ? 'bump' : null;
    const once = await w.made();
    f.plan.failOn = (key, _data, ifTag) =>
      key.endsWith('document-numbering') && ifTag !== undefined ? 'moved' : null;

    const refused = await w.office.call.send('POST', ROUTES.orders, w.body());
    f.plan.failOn = undefined;
    const next = await w.made();

    expect(once.record.number).toBe('DH-00002');
    expect(refused.statusCode).toBe(503);
    expect(next.record.number).toBe('DH-00003');
    expect((await w.ordersOn(DAY)).records).toHaveLength(3);
  });
});

describe('Rows 19 and 20: every write names the tag, and a stop between two writes leaves a valid state', () => {
  it('answers 409 with the order as it is now when someone saves it between the read and the write, on the save, the confirm and the order’s cancel', async () => {
    const f = flaky();
    const w = await ordersTenant(cs, { wrap: f.wrap });
    const draft = await w.made();
    const sent = await w.confirmed(await w.made());
    const acts: ['PUT' | 'POST', string, typeof draft, object][] = [
      ['PUT', orderRoutes.one(draft.record.id), draft, w.resaveBody({ customerId: w.ids.lan })],
      ['POST', orderRoutes.confirm(draft.record.id), draft, w.sendBody(draft)],
      ['POST', orderRoutes.cancel(sent.record.id), sent, {}],
    ];

    for (const [method, url, doc, body] of acts) {
      const { v } = await w.read(DAY, doc.record.id);
      f.plan.failOn = (key) => (key.includes('.orders.') ? 'bump' : null);
      const reply = await w.office.call.send(method, url, { ...body, version: v });
      f.plan.failOn = undefined;

      expect(reply.statusCode).toBe(409);
      const { current } = reply.json<{ current: OrderDoc }>();
      expect(current.record).toEqual(await w.storedOrder(doc.record.id));
      expect(current.record).toMatchObject({ state: doc.record.state, extra: { bumped: true } });
    }
  });

  it('lands a save, a confirm and a cancel though someone saves another order of the day each time, and writes nothing where the day moves at every try', async () => {
    const f = flaky();
    const w = await ordersTenant(cs, { wrap: f.wrap });
    const [one, two, three] = [await w.made(), await w.made(), await w.confirmed(await w.made())];
    const request = await w.requestDoc(three.record.request!.id);
    // the write of the day moves once, as another person's save of it: both lists are read again, and it lands
    let once = true;
    f.plan.failOn = (key) => {
      const now = key.includes('.orders.') && once;
      if (now) once = false;
      return now ? 'moved' : null;
    };
    expect((await w.confirmed(one)).record.state).toBe('confirmed');
    expect(once).toBe(false);

    const draft = two.record;
    for (const day of ['.orders.', '.deliveries.']) {
      f.plan.failOn = (key) => (key.includes(day) ? 'moved' : null);
      const [act, version] =
        day === '.orders.'
          ? [orderRoutes.cancel(draft.id), two.v]
          : [deliveryRoutes.cancel(request.record.id), request.v];
      expect((await w.office.call.send('POST', act, { version })).statusCode).toBe(503);
    }
    f.plan.failOn = undefined;
    expect((await w.read(DAY, draft.id)).record.state).toBe('draft');
    expect((await w.requestDoc(request.record.id)).record.state).toBe('waiting');
  });

  it('answers a cancel pressed again after its answer was lost, writing nothing and entering nothing more', async () => {
    const logged: ActivityEntry[] = [];
    const w = await ordersTenant(cs, { activity: logTo(logged) });
    const sent = await w.confirmed(await w.made());

    const first = await w.cancelled(sent);
    const entries = logged.length;
    const again = await w.cancelled(sent);

    expect(first.request).toMatchObject({ record: { state: 'cancelled' } });
    expect(again).toEqual({
      ...first,
      copy: { before: first.copy.after, after: first.copy.after },
      request: null,
    });
    expect(logged).toHaveLength(entries);
  });

  it('answers a confirm and a send pressed again after their answer was lost with the order and its request as they stand, writing nothing and entering nothing more, and once the request is delivered too', async () => {
    const logged: ActivityEntry[] = [];
    const w = await ordersTenant(cs, { activity: logTo(logged) });
    const draft = await w.made();
    /** The page's one body of a press, its delivery's id made once: pressed again, it is the same. */
    const bodies = new Map<string, ReturnType<typeof w.sendBody>>();
    const press = async (act: 'confirm' | 'send', doc: typeof draft) => {
      const body = bodies.get(`${act}${doc.v}`) ?? w.sendBody(doc);
      bodies.set(`${act}${doc.v}`, body);
      return w.orderDoc(await w.office.call.send('POST', orderRoutes[act](doc.record.id), body));
    };
    /** The same press twice: the second is answered as the first was, and nothing moved or was entered. */
    const twice = async (act: 'confirm' | 'send', doc: typeof draft) => {
      const first = await press(act, doc);
      const entries = logged.length;
      const days = [await w.ordersOn(DAY), await w.deliveriesOn(DAY)];
      const { copy, request } = first;
      expect(await press(act, doc)).toEqual({
        ...first,
        copy: { before: copy.after, after: copy.after },
        request: { ...request, copy: { before: request!.copy.after, after: request!.copy.after } },
      });
      expect([await w.ordersOn(DAY), await w.deliveriesOn(DAY)]).toEqual(days);
      expect(logged).toHaveLength(entries);
      return first;
    };

    const confirmed = await twice('confirm', draft);
    const request = confirmed.request!;
    await w.office.call.send('POST', deliveryRoutes.cancel(request.record.id), {
      version: request.v,
    });
    const freed = await w.read(DAY, draft.record.id);
    const sent = await twice('send', { ...draft, ...freed });

    const key = w.t.keys.deliveries(DAY);
    const held = (await w.t.client.getRecord(key))!;
    const list = storedDeliveriesSchema.parse(held.data);
    const delivered = { ...sent.request!.record, state: 'delivered', deliveredAt: 1 };
    const records = list.records.map((one) =>
      one.record.id === delivered.id ? { ...one, record: delivered } : one,
    );
    await w.t.client.putRecord(key, { ...list, records }, held.tag);
    expect((await press('send', { ...draft, ...freed })).request!.record).toEqual(delivered);
  });

  it('answers 409 to a confirm and a send pressed again to another driver or for another day, and to one whose request was cancelled since, and makes no second request', async () => {
    const w = await ordersTenant(cs);
    const draft = await w.made();
    const { request } = await w.confirmed(draft);
    const status = async (act: 'confirm' | 'send', body: object) =>
      (await w.office.call.send('POST', orderRoutes[act](draft.record.id), body)).statusCode;

    for (const act of ['confirm', 'send'] as const) {
      expect(await status(act, w.sendBody(draft, w.driverTwo))).toBe(409);
      expect(await status(act, w.sendBody(draft, w.driverOne, { day: '2026-10-29' }))).toBe(409);
    }
    await w.office.call.send('POST', deliveryRoutes.cancel(request!.record.id), {
      version: request!.v,
    });
    expect(await status('confirm', w.sendBody(draft))).toBe(409);
    expect(await status('send', w.sendBody(draft))).toBe(409);
    expect((await w.deliveriesOn(DAY)).records).toHaveLength(1);
  });

  it('writes neither the order nor its request when the request’s write failed: the order stays a draft, nothing is entered as saved, and the press is made again', async () => {
    const f = flaky();
    const logged: ActivityEntry[] = [];
    const w = await ordersTenant(cs, { wrap: f.wrap, activity: logTo(logged) });
    const draft = await w.made();
    f.plan.failOn = (key) => (key.includes('.deliveries.') ? 'throw' : null);

    const failed = await w.office.call.send(
      'POST',
      orderRoutes.confirm(draft.record.id),
      w.sendBody(draft),
    );
    f.plan.failOn = undefined;
    const shown = await w.read(DAY, draft.record.id);
    const [listed] = await w.shownOn(DAY);
    const again = w.orderDoc(
      await w.office.call.send(
        'POST',
        orderRoutes.confirm(draft.record.id),
        w.sendBody(shown, w.driverTwo),
      ),
    );

    expect(failed.statusCode).toBe(503);
    expect(
      logged.filter((one) => one.action === 'order.confirm' && one.memo.outcome === 'saved'),
    ).toHaveLength(1);
    expect(shown.v).toBe(draft.v);
    expect(shown.record).toMatchObject({ state: 'draft', request: null });
    expect(listed.request).toBeNull();
    expect((await w.deliveriesOn(DAY)).records).toHaveLength(1);
    expect(again.record.request).toMatchObject({
      number: 'GH-00002',
      driver: w.asDriver(w.driverTwo),
    });
  });

  it('counts the request as made when its write landed and its answer was lost', async () => {
    const f = flaky();
    const w = await ordersTenant(cs, { wrap: f.wrap });
    const draft = await w.made();
    f.plan.failOn = (key) => (key.includes('.deliveries.') ? 'lost' : null);

    const sent = w.orderDoc(
      await w.office.call.send('POST', orderRoutes.confirm(draft.record.id), w.sendBody(draft)),
    );
    f.plan.failOn = undefined;

    expect(sent.record.request?.number).toBe('GH-00001');
  });

  it('counts a draft’s save as saved when its write landed and its answer was lost, and fails when it did not land', async () => {
    const f = flaky();
    const w = await ordersTenant(cs, { wrap: f.wrap });
    const draft = await w.made();
    const other = await w.made();
    const url = orderRoutes.one(draft.record.id);
    const save = (over: object, version: string) =>
      w.office.call.send('PUT', url, { ...w.resaveBody(over), version });
    const aimed = (key: string) => key.includes('.orders.');

    f.plan.failOn = (key) => (aimed(key) ? 'lost' : null);
    const lost = w.orderDoc(
      await save({ lines: [{ productId: w.ids.fee, quantity: 4 }] }, draft.v),
    );
    f.plan.failOn = (key) => (aimed(key) ? 'throw' : null);
    const down = await save({ lines: [{ productId: w.ids.fee, quantity: 5 }] }, lost.v);
    f.plan.failOn = undefined;
    const stored = await w.read(DAY, draft.record.id);

    expect(lost.record.total).toBe(200000);
    expect(lost.v).not.toBe(draft.v);
    expect(down.statusCode).toBe(503);
    expect(stored).toEqual({ v: lost.v, record: lost.record });
    expect((await w.read(DAY, other.record.id)).v).toBe(other.v);
  });

  it('does not read another writer’s write as its own lost save: the failure stands and their record is kept', async () => {
    const f = flaky();
    const w = await ordersTenant(cs, { wrap: f.wrap });
    const draft = await w.made();
    // our write is never made, and by the re-read someone else's write holds the record
    f.plan.failOn = (key) => (key.includes('.orders.') ? 'bump-then-throw' : null);

    const reply = await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
      ...w.resaveBody(),
      version: draft.v,
    });
    f.plan.failOn = undefined;

    expect(reply.statusCode).toBe(503);
    expect((await w.read(DAY, draft.record.id)).record.extra).toEqual({ bumped: true });
  });

  it('answers the write’s own 503 when a draft’s save threw and the re-read to recover it failed too', async () => {
    const f = flaky();
    const w = await ordersTenant(cs, { wrap: f.wrap });
    const draft = await w.made();
    f.plan.failOn = (key) => (key.includes('.orders.') ? 'throw' : null);
    f.plan.readsFailAfterThrow = true;

    const reply = await w.office.call.send('PUT', orderRoutes.one(draft.record.id), {
      customerId: draft.record.customer.id,
      lines: draft.record.lines.map(({ productId, quantity }) => ({ productId, quantity })),
      extra: {},
      version: draft.v,
    });

    expect(reply.statusCode).toBe(503);
  });

  it('cancels neither the order nor its request when the order’s write failed: both stand, and the cancel is made again', async () => {
    const f = flaky();
    const w = await ordersTenant(cs, { wrap: f.wrap });
    const sent = await w.confirmed(await w.made());
    const request = await w.requestDoc(sent.record.request!.id);
    f.plan.failOn = (key) => (key.includes('.orders.') ? 'throw' : null);

    const failed = await w.office.call.send('POST', orderRoutes.cancel(sent.record.id), {
      version: sent.v,
    });
    f.plan.failOn = undefined;
    const shown = await w.read(DAY, sent.record.id);
    const done = await w.cancelled(shown);

    expect(failed.statusCode).toBe(503);
    expect(shown.record).toEqual(sent.record);
    expect(shown.v).toBe(sent.v);
    expect((await w.requestDoc(request.record.id)).record.state).toBe('cancelled');
    expect(done.record.state).toBe('cancelled');
  });

  it('cancels an order whose request is gone from the store, and a request whose order is gone, unlinked or linked to another', async () => {
    const w = await ordersTenant(cs);
    const gone = await w.confirmed(await w.made());
    await w.t.client.removeRecord(w.t.keys.deliveries(DAY));
    const cancelledOrder = await w.cancelled(gone);

    const a = await w.confirmed(await w.made());
    const b = await w.confirmed(await w.made());
    const c = await w.confirmed(await w.made());
    const ra = await w.requestDoc(a.record.request!.id);
    const rb = await w.requestDoc(b.record.request!.id);
    const rc = await w.requestDoc(c.record.request!.id);
    await w.alterOrder(a.record.id, null);
    await w.alterOrder(b.record.id, { request: null });
    await w.alterOrder(c.record.id, {
      request: { ...c.record.request, id: newFiledId('deliveries', DAY, UNKNOWN) },
    });
    const replies = await Promise.all(
      [ra, rb, rc].map((r) =>
        w.office.call.send('POST', deliveryRoutes.cancel(r.record.id), {
          version: r.v,
        }),
      ),
    );

    expect(cancelledOrder.record.state).toBe('cancelled');
    expect(replies.map((reply) => reply.statusCode)).toEqual([200, 200, 200]);
    expect(replies.map((reply) => savedDeliverySchema.parse(reply.json()).order)).toEqual([
      null,
      null,
      null,
    ]);
    expect((await w.read(DAY, c.record.id)).record.request).toBeNull();
  });

  it('reads an order whose link names an id that says no day as one with no request, and sends it again', async () => {
    const w = await ordersTenant(cs);
    const sent = await w.confirmed(await w.made());
    await w.alterOrder(sent.record.id, { request: { ...sent.record.request, id: UNKNOWN } });
    const now = await w.storedOrder(sent.record.id);
    const stored = (await w.ordersOn(DAY)).records.find(
      ({ record }) => record.id === sent.record.id,
    )!;

    const again = await w.office.call.send(
      'POST',
      orderRoutes.send(sent.record.id),
      w.sendBody({ v: stored.v, record: now }),
    );

    expect(again.statusCode).toBe(200);
  });
});

describe('Row 21: the driver must be active and hold the right when the request is made', () => {
  it('answers the people who deliver by their department, position or own layer, and not one who left or whose own layer refuses', async () => {
    const w = await ordersTenant(cs);
    await w.t.staff('BY-POS', { position: { 'deliveries.canDeliver': true } });
    await w.t.staff('BY-OWN', { own: { 'deliveries.canDeliver': true } });
    await w.t.staff('REFUSED', {
      department: { 'deliveries.canDeliver': true },
      own: { 'deliveries.canDeliver': false },
    });

    expect(await personCalls.drivers(w.office.call)).toEqual([
      'BY-OWN',
      'BY-POS',
      'DRV-1',
      'DRV-2',
    ]);
  });
});

describe('Row 2 with a request cancelled on the same day: the list keeps the driver of the order still sent', () => {
  it('shows the driver of an order whose request waits, beside a request of the day that was cancelled', async () => {
    const w = await ordersTenant(cs);
    const kept = await w.confirmed(await w.made());
    const dropped = await w.confirmed(await w.made(), w.driverTwo);
    const request = await w.requestDoc(dropped.record.request!.id);
    await w.office.call.send('POST', deliveryRoutes.cancel(request.record.id), {
      version: request.v,
    });

    const listed = await w.shownOn(DAY);

    expect(
      listed.map((one) => [one.id === kept.record.id, one.request?.driver.code ?? null]),
    ).toEqual([
      [false, null],
      [true, 'DRV-1'],
    ]);
  });
});
