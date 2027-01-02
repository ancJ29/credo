import {
  dayCopy,
  type CStorageClient,
  CLIENT_HEADER,
  closeRequestFor,
  copyRoute,
  customerRoutes,
  closedDaysCopySchema,
  deliveriesCopySchema,
  deliveryPhotoReplySchema,
  deliveryRoutes,
  driverDay,
  employeeRoutes,
  listImportRoute,
  newFiledId,
  ordersCopySchema,
  orderRoutes,
  productRoutes,
  reconciliationRoutes,
  recordKeys,
  ROUTES,
  savedOrderSchema,
  signInRoutes,
  stockCopySchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { docIn, docsIn } from '../../tests/lists';
import { DAY, deliverWithPhoto } from '../../tests/orders';
import { personCalls } from '../../tests/staff';
import { tenantStorage } from '../records/records';
import { STOCK_LIST } from '../records/stock';
import { change } from '../records/whole';
import { bffOn, scoped, seedEmployee, seedTenant, signIn, withAuth } from '../../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** A company's closed days of the day, as its own copy holds them. */
async function closedOf(company: { get: (url: string) => Promise<{ json: () => unknown }> }) {
  const reply = await company.get(copyRoute(dayCopy('closed-days', DAY)));
  const copy = closedDaysCopySchema.parse(reply.json());
  return copy.changed ? copy.data : expect.unreachable('no version was sent');
}

/** A company's deliveries of the day, as its own copy holds them. */
async function dayOf(company: { get: (url: string) => Promise<{ json: () => unknown }> }) {
  const reply = await company.get(copyRoute(dayCopy('deliveries', DAY)));
  const copy = deliveriesCopySchema.parse(reply.json());
  return copy.changed ? copy.data : expect.unreachable('no version was sent');
}

/** Two companies in one service, as a shared box holds them, each with its root signed in; company
 * alpha with a customer, a product, a person, two drivers, a request delivered with its photo and
 * its driver's day closed, and a second driver's request still waiting. Every write c-storage takes
 * is logged, to prove nothing was written. */
async function twoCompanies() {
  const writes: string[] = [];
  const t = await bffOn(cs, {
    wrap: (client): CStorageClient => ({
      ...client,
      async putRecord(key, data, ifTag) {
        writes.push(`put ${key}`);
        return await client.putRecord(key, data, ifTag);
      },
      async putRecords(many) {
        writes.push(...many.map(({ key }) => `put ${key}`));
        return await client.putRecords(many);
      },
      async removeRecord(key, tag) {
        writes.push(`remove ${key}`);
        return await client.removeRecord(key, tag);
      },
    }),
  });
  const alphaId = await seedTenant(t.client, 'alpha');
  const betaId = await seedTenant(t.client, 'beta');
  const alphaApp = scoped(t.app, 'alpha');
  const betaApp = scoped(t.app, 'beta');
  const as = (app: typeof alphaApp, authId: string) => ({
    get: (url: string) => app.inject({ method: 'GET', url, headers: withAuth(authId) }),
    send: (method: 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown) =>
      app.inject({ method, url, headers: withAuth(authId), payload: payload as object }),
  });
  const alphaHandle = (await signIn(alphaApp)).body.authId;
  const alpha = as(alphaApp, alphaHandle);
  const beta = as(betaApp, (await signIn(betaApp)).body.authId);

  const imported = async (route: 'customers' | 'products', row: object) => {
    const reply = await alpha.send('POST', listImportRoute(route), { rows: [row] });
    expect(reply.statusCode).toBe(200);
    return reply.json<{ results: { record: { id: string } }[] }>().results[0].record.id;
  };
  const customerId = await imported('customers', { code: 'KH-1', name: 'Anh Hùng', extra: {} });
  const productId = await imported('products', {
    code: 'VT-1',
    name: 'Xi măng',
    unit: 'bao',
    price: 95000,
    stocked: true,
    extra: {},
  });
  const driver = async (code: string) =>
    (
      await seedEmployee(t.client, alphaId, {
        code,
        permissions: { 'deliveries.canDeliver': true },
      })
    ).employee;
  const first = await driver('DRV-1');
  const second = await driver('DRV-2');
  const person = await alpha.send('POST', ROUTES.employees, {
    name: 'Mai Linh',
    code: 'EMP-1',
    extra: {},
  });
  expect(person.statusCode).toBe(201);
  const personDoc = person.json<{ employee: { employee: { id: string }; version: string } }>()
    .employee;

  /** A draft of alpha's, sent to a driver: the request that waits. */
  const sentTo = async (to: { id: string }) => {
    const made = await alpha.send('POST', ROUTES.orders, {
      id: newFiledId('orders', DAY, newId()),
      customerId,
      lines: [{ productId, quantity: 10 }],
      extra: {},
    });
    expect(made.statusCode).toBe(201);
    const draft = savedOrderSchema.parse(made.json());
    const confirmed = await alpha.send('POST', orderRoutes.confirm(draft.record.id), {
      version: draft.v,
    });
    expect(confirmed.statusCode).toBe(200);
    const sent = await alpha.send('POST', orderRoutes.send(draft.record.id), {
      id: newFiledId('deliveries', DAY, newId()),
      version: savedOrderSchema.parse(confirmed.json()).v,
      driverId: to.id,
      day: DAY,
    });
    expect(sent.statusCode).toBe(200);
    const order = savedOrderSchema.parse(sent.json());
    const request = (await dayOf(alpha)).records.find(
      ({ record }) => record.id === order.record.request!.id,
    )!;
    return { order, request };
  };
  const delivered = await sentTo(first);
  const driverCall = as(
    alphaApp,
    (await signIn(alphaApp, { name: 'DRV-1', password: 'Staff-pass-1!' })).body.authId,
  );
  const done = await deliverWithPhoto(driverCall, delivered.request.record.id, delivered.request.v);
  expect(done.statusCode).toBe(200);
  const requests = (await dayOf(alpha)).records.map(({ record }) => record);
  const closed = await alpha.send(
    'POST',
    reconciliationRoutes.close(DAY, first.id),
    closeRequestFor(driverDay(requests, first.id), 0),
  );
  expect(closed.statusCode).toBe(200);
  const waiting = await sentTo(second);

  writes.length = 0;
  return {
    ...t,
    alpha,
    alphaHandle,
    beta,
    alphaId,
    betaId,
    customerId,
    productId,
    secondDriverId: second.id,
    personId: personDoc.employee.id,
    personVersion: personDoc.version,
    order: delivered.order,
    delivered: delivered.request,
    waiting,
    writes,
  };
}

describe('Orders: a second company cannot reach the first one’s', () => {
  it('answers company beta its own day, which holds none of company alpha’s orders', async () => {
    const w = await twoCompanies();
    const day = async (company: typeof w.beta) =>
      ordersCopySchema.parse((await company.get(copyRoute(dayCopy('orders', DAY)))).json());

    expect(await day(w.beta)).toMatchObject({ data: { records: [] } });
    const numbers = ['DH-261028-001', 'DH-261028-002'].map((number) => ({ record: { number } }));
    expect(await day(w.alpha)).toMatchObject({ data: { records: numbers } });
  });

  it('answers 404 to company beta saving over or cancelling company alpha’s order, and writes nothing', async () => {
    const w = await twoCompanies();
    const draft = await w.alpha.send('POST', ROUTES.orders, {
      id: newFiledId('orders', DAY, newId()),
      customerId: w.customerId,
      lines: [{ productId: w.productId, quantity: 1 }],
      extra: {},
    });
    const doc = savedOrderSchema.parse(draft.json());
    w.writes.length = 0;

    const save = await w.beta.send('PUT', orderRoutes.one(doc.record.id), {
      version: doc.v,
      customerId: w.customerId,
      lines: [{ productId: w.productId, quantity: 99 }],
      extra: {},
    });
    const cancel = await w.beta.send('POST', orderRoutes.cancel(doc.record.id), {
      version: doc.v,
    });

    const history = await w.beta.get(orderRoutes.history(doc.record.id));

    expect([save.statusCode, cancel.statusCode, history.statusCode]).toEqual([404, 404, 404]);
    expect(w.writes).toEqual([]);
    const day = (await w.alpha.get(copyRoute(dayCopy('orders', DAY)))).json<object>();
    const kept = { v: doc.v, record: doc.record };
    expect(day).toMatchObject({ data: { records: expect.arrayContaining([kept]) as unknown } });
  });
});

describe('The stock: a second company cannot reach the first one’s figures', () => {
  it('stock-columns#1: sends company beta its own empty list, whatever version of company alpha’s it sends, and alpha its figures', async () => {
    const w = await twoCompanies();
    const asking = { storage: tenantStorage(w.client, w.alphaId), log: { info: () => undefined } };
    await change(asking, STOCK_LIST, () => ({
      put: [{ id: w.productId, hand: 5_000, held: 1_000 }],
      answer: null,
    }));
    const alone = stockCopySchema.parse((await w.alpha.get(copyRoute('stock'))).json());
    if (!alone.changed) throw new Error('a call with no version is answered whole');
    expect(alone.data.records.map(({ record }) => [record.id, record.hand])).toEqual([
      [w.productId, 5_000],
    ]);

    const read = await w.beta.get(`${copyRoute('stock')}?version=${alone.version}`);
    expect(stockCopySchema.parse(read.json())).toMatchObject({
      changed: true,
      version: '',
      data: { records: [] },
    });
  });
});

describe('Deliveries: a second company cannot reach the first one’s', () => {
  it('sends company beta its own empty day, whatever version of company alpha’s it sends, with none of alpha’s requests or closed days', async () => {
    const w = await twoCompanies();
    const url = copyRoute(dayCopy('deliveries', DAY));
    const { version } = (await w.alpha.get(url)).json<{ version: string }>();

    const read = await w.beta.get(`${url}?version=${version}`);

    expect(read.statusCode).toBe(200);
    expect(read.json()).toEqual({ changed: true, version: '', data: { records: [] } });
    expect((await dayOf(w.alpha)).records).toHaveLength(2);
  });

  it('answers 404 to company beta reading company alpha’s delivered request’s photo, 200 to alpha', async () => {
    const w = await twoCompanies();
    const id = w.delivered.record.id;

    const own = await w.alpha.get(deliveryRoutes.photo(id));
    const other = await w.beta.get(deliveryRoutes.photo(id));

    expect(own.statusCode).toBe(200);
    // the key names the company by its code, never by its id, and no other company's
    const url = deliveryPhotoReplySchema.parse(own.json()).photos[0].url!;
    expect(new URL(url).pathname).toMatch(
      new RegExp(`^/bucket/local/alpha/delivery/[0-9-]{10}/[0-9A-Z]{26}\\.jpg$`),
    );
    expect(url).not.toContain('/beta/');
    expect(other.statusCode).toBe(404);
  });

  it('gives company beta no photo reading the photo of a delivered request of its own that has none, though alpha’s request has the same id and a photo', async () => {
    const w = await twoCompanies();
    const id = w.delivered.record.id;
    // The request is found under beta's key, so only the photo's own key can send beta to alpha's.
    const held = await w.client.getRecord(recordKeys.tenant(w.alphaId).deliveries(DAY));
    await w.client.putRecord(recordKeys.tenant(w.betaId).deliveries(DAY), held!.data, null);

    const own = await dayOf(w.beta);
    const photo = await w.beta.get(deliveryRoutes.photo(id));

    expect(own.records.some(({ record }) => record.id === id)).toBe(true);
    expect(photo.statusCode).toBe(200);
    expect(photo.json()).toEqual({ photos: [] });
  });

  it('answers 404 to company beta cancelling company alpha’s request, and writes nothing', async () => {
    const w = await twoCompanies();
    const id = w.waiting.request.record.id;
    w.writes.length = 0;

    const cancel = await w.beta.send('POST', deliveryRoutes.cancel(id), {
      version: w.waiting.request.v,
    });

    expect(cancel.statusCode).toBe(404);
    expect(w.writes).toEqual([]);
    expect((await dayOf(w.alpha)).records).toContainEqual(w.waiting.request);
  });
});

describe('Staff: a second company cannot reach the first one’s', () => {
  it('answers company beta its own staff alone, whatever version of company alpha’s it sends', async () => {
    const w = await twoCompanies();
    const held = (await personCalls.copy(w.alpha)).version;

    const asked = await w.beta.get(`/api/copies/staff?version=${held}`);

    expect(asked.statusCode).toBe(200);
    expect(asked.body).not.toContain(w.personId);
    expect(asked.json()).toMatchObject({ changed: true, data: { people: [] } });
    expect((await personCalls.doc(w.alpha, w.personId)).employee.id).toBe(w.personId);
  });

  it('answers 404 to company beta saving over, archiving, deleting or setting the password of company alpha’s person, and writes nothing', async () => {
    const w = await twoCompanies();

    const save = await w.beta.send('PUT', employeeRoutes.one(w.personId), {
      version: w.personVersion,
      name: 'Taken over',
      extra: {},
    });
    const archive = await w.beta.send('POST', employeeRoutes.archive(w.personId), {
      version: w.personVersion,
    });
    const password = await w.beta.send('PUT', employeeRoutes.password(w.personId), {
      password: null,
    });

    const remove = await w.beta.send('POST', employeeRoutes.delete(w.personId), {
      version: w.personVersion,
    });

    expect([save.statusCode, archive.statusCode, password.statusCode, remove.statusCode]).toEqual([
      404, 404, 404, 404,
    ]);
    expect(password.body).not.toContain('"password"');
    expect(w.writes).toEqual([]);
    const after = await personCalls.doc(w.alpha, w.personId);
    expect(after.employee).toMatchObject({ name: 'Mai Linh', archived: false });
    expect(after.version).toBe(w.personVersion);
  });
});

describe('A person’s passkeys: a second company’s root cannot count or remove the first one’s', () => {
  it('answers 404 to company beta counting or removing company alpha’s person’s passkeys, writes nothing, and the passkeys stay', async () => {
    const w = await twoCompanies();
    const key = recordKeys.tenant(w.alphaId).passkeys(w.personId);
    const held = {
      passkeys: [
        { id: 'k', publicKey: 'AA', counter: 0, transports: [], addedAt: 1, lastUsedAt: null },
      ],
      spent: [],
    };
    await w.client.putRecord(key, held, null);
    w.writes.length = 0;

    const count = await w.beta.get(signInRoutes.employeePasskeys(w.personId));
    const removed = await w.beta.send('DELETE', signInRoutes.employeePasskeys(w.personId));

    expect([count.statusCode, removed.statusCode]).toEqual([404, 404]);
    expect(w.writes).toEqual([]);
    expect((await w.client.getRecord(key))?.data).toEqual(held);
    expect((await w.alpha.get(signInRoutes.employeePasskeys(w.personId))).json()).toEqual({
      count: 1,
    });
  });
});

describe('Closed days: a second company cannot reach the first one’s', () => {
  it('sends company beta its own empty list of closed days, whatever version of company alpha’s it sends, with none of alpha’s', async () => {
    const w = await twoCompanies();
    const url = copyRoute(dayCopy('closed-days', DAY));
    const { version } = (await w.alpha.get(url)).json<{ version: string }>();

    const read = await w.beta.get(`${url}?version=${version}`);

    expect(read.statusCode).toBe(200);
    expect(read.json()).toEqual({ changed: true, version: '', data: { records: [] } });
    expect((await closedOf(w.alpha)).records).toHaveLength(1);
    expect((await w.alpha.get(url)).statusCode).toBe(200);
  });

  it('answers 404 to company beta closing the open day of company alpha’s driver, and writes nothing', async () => {
    const w = await twoCompanies();

    const close = await w.beta.send('POST', reconciliationRoutes.close(DAY, w.secondDriverId), {
      delivered: [],
      waiting: [w.waiting.request.record.id],
    });

    expect(close.statusCode).toBe(404);
    expect(w.writes).toEqual([]);
    expect((await closedOf(w.alpha)).records).toHaveLength(1);
  });
});

describe('A product’s stock: a second company cannot reach the first one’s', () => {
  it('own-stock#13: answers 404 to company beta reading or counting company alpha’s product by its id, and writes nothing', async () => {
    const w = await twoCompanies();
    const counted = await w.alpha.send('POST', productRoutes.count(w.productId), {
      counted: 10_000,
      version: '',
    });
    expect(counted.statusCode).toBe(200);
    w.writes.length = 0;

    const read = await w.beta.get(productRoutes.stock(w.productId));
    const count = await w.beta.send('POST', productRoutes.count(w.productId), {
      counted: 1,
      version: '',
    });

    expect([read.statusCode, count.statusCode]).toEqual([404, 404]);
    expect(w.writes).toEqual([]);
    expect((await w.alpha.get(productRoutes.stock(w.productId))).json()).toMatchObject({
      hand: 10_000,
    });
  });
});

describe('The customer and product lists: a second company cannot reach the first one’s', () => {
  it.each([
    { kind: 'customers', one: customerRoutes.one },
    { kind: 'products', one: productRoutes.one },
  ] as const)(
    'answers 404 to company beta saving over or deleting one of company alpha’s $kind by its id, sends it an empty list, and writes nothing',
    async ({ kind, one }) => {
      const w = await twoCompanies();
      const id = kind === 'customers' ? w.customerId : w.productId;
      const { v: version } = await docIn(w.alpha, kind, id);
      w.writes.length = 0;

      const save = await w.beta.send('PUT', one(id), {
        version,
        name: 'Taken over',
        extra: {},
        ...(kind === 'products' ? { unit: 'bao', price: 1, stocked: true } : {}),
      });
      const gone = await w.beta.send('DELETE', one(id), { version });

      expect([save.statusCode, gone.statusCode]).toEqual([404, 404]);
      expect(await docsIn(w.beta, kind)).toEqual([]);
      expect(w.writes).toEqual([]);
      expect((await docIn(w.alpha, kind, id)).v).toBe(version);
    },
  );

  it.each(['customers', 'products', 'stock'] as const)(
    'answers 401 to a session of company alpha that asks company beta’s copy of the %s',
    async (kind) => {
      const w = await twoCompanies();

      const reply = await w.app.inject({
        method: 'GET',
        url: copyRoute(kind),
        headers: { ...withAuth(w.alphaHandle), [CLIENT_HEADER]: 'beta' },
      });

      expect(reply.statusCode).toBe(401);
    },
  );
});
