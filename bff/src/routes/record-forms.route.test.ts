import {
  copyRoute,
  customerRoutes,
  customerSchema,
  dayCopy,
  deliveryRequestSchema,
  deliveryRoutes,
  employeeRoutes,
  employeeSchema,
  newFiledId,
  orderRoutes,
  orderSchema,
  productRoutes,
  productSchema,
  reconciliationRoutes,
  reconciliationSchema,
  ROUTES,
  savedOrderSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, ordersTenant } from '../../tests/orders';
import { personCalls } from '../../tests/staff';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** What a later release may have written, and what a limit tightened since refuses. */
const LONG = 'x'.repeat(300);
/** A record as the store holds it: the fields this test reads or writes, and whatever else. */
type Rec = {
  id: string;
  code?: string;
  name?: string;
  state?: string;
  archived?: boolean;
  schemaVersion?: string;
  renamed?: string;
  later?: unknown;
  department?: unknown;
  extra: Record<string, unknown>;
  lines: Record<string, unknown>[];
  customer: Record<string, unknown>;
};
type Raw = {
  later?: unknown;
  records: { v: string; later?: unknown; record: Rec }[];
};
type Call = Awaited<ReturnType<typeof ordersTenant>>['office']['call'];
type Client = Awaited<ReturnType<typeof ordersTenant>>['t']['client'];

/** A list as the store holds it, taken apart: what it holds is what the code may not know. The first record
 * gets a field in the list, one beside `v`, one in the record, one inside a part of it, and `over` is
 * a value over today's limit. */
async function written(
  client: Client,
  key: string,
  id: string,
  inside: (record: Rec) => void,
  over: (record: Rec) => void,
) {
  const held = (await client.getRecord(key))!;
  const list = held.data as Raw;
  const first = list.records.find(({ record }) => record.id === id)!;
  list.later = { fieldInTheList: 1 };
  first.later = { besideV: 2 };
  first.record.later = { inTheRecord: 3 };
  inside(first.record);
  over(first.record);
  await client.putRecord(key, list, held.tag);
}

/** The list as the store holds it now. */
const rawOf = async (client: Client, key: string) => (await client.getRecord(key))!.data as Raw;
/** What the first record of a list must still hold after any act made in it. */
function expectKept(list: Raw, id: string) {
  expect(list.later).toEqual({ fieldInTheList: 1 });
  const first = list.records.find(({ record }) => record.id === id)!;
  expect(first.later).toEqual({ besideV: 2 });
  expect(first.record.later).toEqual({ inTheRecord: 3 });
  return first;
}
const COPY = async (call: Pick<Call, 'get'>, route: string) => {
  const reply = await call.get(route);
  expect(reply.statusCode).toBe(200);
  return reply.json<{ data: Raw }>().data;
};

describe.each([
  { name: 'customers', route: ROUTES.customers, one: customerRoutes.one },
  { name: 'products', route: ROUTES.products, one: productRoutes.one },
] as const)('The $name, written with what this version does not know', (list) => {
  const body = (over: object = {}) =>
    list.name === 'customers'
      ? { code: 'KH-9', name: 'Mới', extra: {}, ...over }
      : { code: 'SP-9', name: 'Mới', unit: 'bao', price: 10, stocked: true, extra: {}, ...over };
  const saveBody = (version: string, over: object = {}) => {
    const { code: _, ...rest } = body();
    return { ...rest, version, ...over };
  };

  it('opens, takes another record, takes a save of its own and a delete, and keeps everything it does not know', async () => {
    const w = await ordersTenant(cs);
    const key = w.t.keys[list.name];
    const held = (await rawOf(w.t.client, key)).records.length;
    const made = await w.t.rootCall.send('POST', list.route, body());
    expect(made.statusCode).toBe(200);
    const id = made.json<{ record: { id: string } }>().record.id;
    await written(
      w.t.client,
      key,
      id,
      (record) => {
        record.extra = { ...record.extra, deep: { later: 'inside' } };
      },
      (record) => {
        record.name = LONG;
      },
    );

    // it opens: the copy answers, with the value over the limit and every unknown field
    const opened = await COPY(w.t.rootCall, copyRoute(list.name));
    expectKept(opened, id);
    expect(opened.records.find(({ record }) => record.id === id)!.record.name).toBe(LONG);

    // another record is saved
    const other = await w.t.rootCall.send('POST', list.route, body({ code: 'ZZ-9', name: 'Khác' }));
    expect(other.statusCode).toBe(200);
    const first = expectKept(await rawOf(w.t.client, key), id);
    expect(first.record.name).toBe(LONG);

    // an act on the record itself: its own save, which sends a name within the limit
    const version = first.v;
    const saved = await w.t.rootCall.send('PUT', list.one(id), saveBody(version, { name: 'Ngắn' }));
    expect(saved.statusCode).toBe(200);
    const after = expectKept(await rawOf(w.t.client, key), id);
    expect(after.record.name).toBe('Ngắn');
    expect(after.record.schemaVersion).toMatch(/^\d{8}-\d{4}-[0-9a-f]{4}$/);
    expect(after.v).not.toBe(version);
    expect((await rawOf(w.t.client, key)).records).toHaveLength(held + 2);

    // and its delete
    const removed = await w.t.rootCall.send('DELETE', list.one(id), { version: after.v });
    expect(removed.statusCode).toBe(200);
    const left = await rawOf(w.t.client, key);
    expect(left.later).toEqual({ fieldInTheList: 1 });
    expect(left.records).toHaveLength(held + 1);
    expect(left.records.map(({ record }) => record.code)).toContain('ZZ-9');
  });

  it('reads a version it does not know, saves over it and keeps it', async () => {
    const w = await ordersTenant(cs);
    const key = w.t.keys[list.name];
    const made = await w.t.rootCall.send('POST', list.route, body());
    const id = made.json<{ record: { id: string } }>().record.id;
    const newer = '29990101-0000-ffff';
    await written(
      w.t.client,
      key,
      id,
      (record) => {
        record.schemaVersion = newer;
        record.renamed = 'a field a later form split off';
      },
      () => undefined,
    );
    expectKept(await COPY(w.t.rootCall, copyRoute(list.name)), id);
    const { v } = (await rawOf(w.t.client, key)).records.find(({ record }) => record.id === id)!;

    const saved = await w.t.rootCall.send('PUT', list.one(id), saveBody(v, { name: 'Sửa' }));

    expect(saved.statusCode).toBe(200);
    const kept = expectKept(await rawOf(w.t.client, key), id);
    expect(kept.record).toMatchObject({
      name: 'Sửa',
      schemaVersion: newer,
      renamed: 'a field a later form split off',
    });
  });

  it('stamps a record it writes with the form it has, and a read writes nothing', async () => {
    const w = await ordersTenant(cs);
    const key = w.t.keys[list.name];
    const made = await w.t.rootCall.send('POST', list.route, body());
    const id = made.json<{ record: { id: string } }>().record.id;
    const before = await w.t.client.getRecord(key);
    expect((await rawOf(w.t.client, key)).records[0].record.schemaVersion).toMatch(
      /^\d{8}-\d{4}-[0-9a-f]{4}$/,
    );
    await COPY(w.t.rootCall, copyRoute(list.name));
    expect(await w.t.client.getRecord(key)).toEqual(before);
    expect(id).toBeDefined();
  });
});

describe('The staff, written with what this version does not know', () => {
  it('opens, takes another person, locks the person, and keeps everything it does not know', async () => {
    const w = await ordersTenant(cs);
    const key = w.t.keys.employees;
    const held = (await rawOf(w.t.client, key)).records.length;
    const { employee } = (await personCalls.added(w.t.rootCall, { code: 'LATE-1' })).employee;
    await written(
      w.t.client,
      key,
      employee.id,
      (record) => {
        record.department = null;
        record.extra = { ...record.extra, deep: { later: 'inside' } };
      },
      (record) => {
        record.name = LONG;
      },
    );

    const opened = (await personCalls.copy(w.t.rootCall)).data.people.find(
      (one) => one.employee.id === employee.id,
    )!;
    expect(opened.employee.name).toBe(LONG);
    expect((opened.employee as Record<string, unknown>).later).toEqual({ inTheRecord: 3 });

    expect((await personCalls.add(w.t.rootCall, { code: 'LATE-2', name: 'Khác' })).statusCode).toBe(
      201,
    );
    const first = expectKept(await rawOf(w.t.client, key), employee.id);

    const locked = await w.t.rootCall.send('POST', employeeRoutes.archive(employee.id), {
      version: first.v,
    });
    expect(locked.statusCode).toBe(200);
    const after = expectKept(await rawOf(w.t.client, key), employee.id);
    expect(after.record.archived).toBe(true);
    expect(after.record.name).toBe(LONG);
    expect(after.record.extra.deep).toEqual({ later: 'inside' });
    expect((await rawOf(w.t.client, key)).records).toHaveLength(held + 2);
  });
});

describe('The orders and the deliveries, written with what this version does not know', () => {
  it('opens, takes another order, confirms the order, and keeps everything it does not know, the customer’s copy inside it too', async () => {
    const w = await ordersTenant(cs);
    const key = w.t.keys.orders(DAY);
    const draft = await w.made();
    const id = draft.record.id;
    await written(
      w.t.client,
      key,
      id,
      (record) => {
        record.lines[0].later = { inALine: 4 };
        record.customer.later = { inTheCopy: 5 };
      },
      (record) => {
        record.customer.name = LONG;
        record.lines[0].name = LONG;
      },
    );

    const opened = await COPY(w.office.call, copyRoute(dayCopy('orders', DAY)));
    expectKept(opened, id);
    expect(opened.records.find(({ record }) => record.id === id)!.record.customer.name).toBe(LONG);

    await w.made({ customerId: w.ids.lan });
    const first = expectKept(await rawOf(w.t.client, key), id);

    const confirmed = await w.t.rootCall.send('POST', orderRoutes.confirm(id), {
      version: first.v,
    });
    expect(confirmed.statusCode).toBe(200);
    const sent = await w.t.rootCall.send('POST', orderRoutes.send(id), {
      id: newFiledId('deliveries', DAY, newId()),
      version: savedOrderSchema.parse(confirmed.json()).v,
      driverId: w.driverOne.employee.id,
      day: DAY,
    });
    expect(sent.statusCode).toBe(200);

    const after = expectKept(await rawOf(w.t.client, key), id);
    expect(after.record.state).toBe('confirmed');
    expect(after.record.lines[0].later).toEqual({ inALine: 4 });
    expect(after.record.customer).toMatchObject({ name: LONG, later: { inTheCopy: 5 } });
    expect((await rawOf(w.t.client, key)).records).toHaveLength(2);
  });

  it('opens the day’s requests, takes another, cancels the request, and keeps everything it does not know', async () => {
    const w = await ordersTenant(cs);
    const sent = await w.confirmed(await w.made());
    const requestId = sent.record.request!.id;
    const key = w.t.keys.deliveries(DAY);
    await written(
      w.t.client,
      key,
      requestId,
      (record) => {
        record.lines[0].later = { inALine: 4 };
      },
      (record) => {
        record.customer.name = LONG;
      },
    );

    const opened = await COPY(w.office.call, copyRoute(dayCopy('deliveries', DAY)));
    expectKept(opened, requestId);

    await w.confirmed(await w.made({ customerId: w.ids.lan }));
    const first = expectKept(await rawOf(w.t.client, key), requestId);
    expect((await rawOf(w.t.client, key)).records).toHaveLength(2);

    const cancelled = await w.office.call.send('POST', deliveryRoutes.cancel(requestId), {
      version: first.v,
    });
    expect(cancelled.statusCode).toBe(200);
    const after = expectKept(await rawOf(w.t.client, key), requestId);
    expect(after.record.state).toBe('cancelled');
    expect(after.record.lines[0].later).toEqual({ inALine: 4 });
    expect(after.record.customer.name).toBe(LONG);
  });
});

describe('What the server writes and answers is read by the strict schemas', () => {
  /** Every record of a list in the store, read by `schema`: a field no schema names, or a value over a
   * limit, fails here, which the tolerant reading the pages and the routes use no longer does. */
  const strict = (
    reading: { parse: (value: unknown) => unknown },
    records: { record: unknown }[],
    count: number,
  ) => {
    expect(records).toHaveLength(count);
    for (const { record } of records) reading.parse(record);
  };

  it('holds, after one write of each kind, every record the store keeps and every copy answers within the strict schema of its kind', async () => {
    const w = await ordersTenant(cs);
    const customer = await w.t.rootCall.send('POST', ROUTES.customers, {
      code: 'KH-9',
      name: 'Mới',
      extra: {},
    });
    const product = await w.t.rootCall.send('POST', ROUTES.products, {
      code: 'SP-9',
      name: 'Mới',
      unit: 'bao',
      price: 10,
      stocked: true,
      extra: {},
    });
    expect([customer.statusCode, product.statusCode]).toEqual([200, 200]);
    await personCalls.added(w.t.rootCall, { code: 'LATE-1' });
    const sent = await w.confirmed(await w.made());
    const requestId = sent.record.request!.id;
    const closed = await w.t.rootCall.send(
      'POST',
      reconciliationRoutes.close(DAY, w.driverOne.employee.id),
      { delivered: [], waiting: [requestId] },
    );
    expect(closed.statusCode).toBe(200);

    // the store
    const stored = async (key: string) => await rawOf(w.t.client, key);
    const customers = await stored(w.t.keys.customers);
    strict(customerSchema, customers.records, customers.records.length);
    const products = await stored(w.t.keys.products);
    strict(productSchema, products.records, products.records.length);
    const staff = await stored(w.t.keys.employees);
    strict(employeeSchema, staff.records, staff.records.length);
    const orders = await stored(w.t.keys.orders(DAY));
    strict(orderSchema, orders.records, orders.records.length);
    const deliveries = await stored(w.t.keys.deliveries(DAY));
    strict(deliveryRequestSchema, deliveries.records, deliveries.records.length);
    const closedDays = await stored(w.t.keys.closedDays(DAY));
    strict(reconciliationSchema, closedDays.records, 1);

    // the copies, as a person is answered them
    const copied = async (route: string) => (await COPY(w.t.rootCall, route)).records;
    strict(customerSchema, await copied(copyRoute('customers')), customers.records.length);
    strict(productSchema, await copied(copyRoute('products')), products.records.length);
    strict(orderSchema, await copied(copyRoute(dayCopy('orders', DAY))), orders.records.length);
    const requests = await COPY(w.t.rootCall, copyRoute(dayCopy('deliveries', DAY)));
    strict(deliveryRequestSchema, requests.records, deliveries.records.length);
    strict(
      employeeSchema,
      (await personCalls.copy(w.t.rootCall)).data.people.map(({ employee }) => ({
        record: employee,
      })),
      staff.records.length,
    );
  });
});
