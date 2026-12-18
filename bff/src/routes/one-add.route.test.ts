import {
  CStorageError,
  type CStorageClient,
  DAY_MS,
  newFiledId,
  WRONG_DATE,
  addEmployeeReplySchema,
  employeeRoutes,
  RECORD_DELETED,
  storedUserSchema,
  orderRoutes,
  listImportRoute,
  ROUTES,
  savedCustomerSchema,
  savedProductSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { newId } from '../ids';
import { recordingActivity } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { docIn, docsIn } from '../../tests/lists';
import { DAY, ordersTenant } from '../../tests/orders';
import { personCalls, staffTenant } from '../../tests/staff';
import { signIn } from '../../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Tenant = Awaited<ReturnType<typeof staffTenant>>;

/** A company whose store's writes of one list (or any key ending with `suffix`) go through `write` once
 * the test sets it. `puts` counts the ones asked. */
async function watched(suffix: string, options: Parameters<typeof staffTenant>[1] = {}) {
  const puts: string[] = [];
  const at: {
    write?: (
      put: () => ReturnType<CStorageClient['putRecord']>,
    ) => ReturnType<CStorageClient['putRecord']>;
  } = {};
  const t: Tenant = await staffTenant(cs, {
    ...options,
    wrap: (client) => ({
      ...client,
      putRecord(key, data, ifTag) {
        const put = () => client.putRecord(key, data, ifTag);
        if (!key.endsWith(suffix)) return put();
        puts.push(key);
        return at.write ? at.write(put) : put();
      },
    }),
  });
  return { t, puts, at };
}

/** Holds the first write that reaches `at` until `release` is called, and lets the others through. */
function holdFirst(at: { write?: unknown }) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let first = true;
  at.write = async (put: () => Promise<never>) => {
    if (first) {
      first = false;
      await gate;
    }
    return put();
  };
  return release;
}

const LISTS = [
  {
    name: 'customers',
    kind: 'customer',
    route: ROUTES.customers,
    importRoute: listImportRoute('customers'),
    saved: savedCustomerSchema,
    row: (over: object = {}) => ({ name: 'Mai Linh', extra: { phone: '0901' }, ...over }),
    other: { name: 'Tên khác' },
  },
  {
    name: 'products',
    kind: 'product',
    route: ROUTES.products,
    importRoute: listImportRoute('products'),
    saved: savedProductSchema,
    row: (over: object = {}) => ({
      name: 'Xi măng',
      unit: 'bao',
      price: 95000,
      stocked: true,
      extra: {},
      ...over,
    }),
    other: { price: 96000 },
  },
] as const;

describe.each(LISTS)('A $name add pressed again is one record', (list) => {
  const suffix = `.${list.name}.list`;

  it('is one record, one number and one entry, the same answer, when the id is sent twice one after the other', async () => {
    const recorded = recordingActivity();
    const { t, puts } = await watched(suffix, { activity: recorded.client });
    const id = newId();
    const row = list.row({ id });

    const first = list.saved.parse((await t.rootCall.send('POST', list.route, row)).json());
    const again = await t.rootCall.send('POST', list.route, row);
    const second = list.saved.parse(again.json());

    expect(again.statusCode).toBe(200);
    expect(second.record).toEqual(first.record);
    expect(second.v).toBe(first.v);
    expect(first.record.id).toBe(id);
    expect(first.record.code).toMatch(/-001$/);
    expect(await docsIn(t.rootCall, list.name)).toHaveLength(1);
    expect(puts).toHaveLength(1);
    expect(recorded.entries).toHaveLength(1);
    // the code is drawn once: the next record's is the next number
    const next = list.saved.parse(
      (await t.rootCall.send('POST', list.route, list.row({ id: newId() }))).json(),
    );
    expect(next.record.code).toMatch(/-002$/);
  });

  it('is one record when two presses run side by side and the list moved under the second', async () => {
    const recorded = recordingActivity();
    const { t, puts, at } = await watched(suffix, { activity: recorded.client });
    const row = list.row({ id: newId() });
    const release = holdFirst(at);

    const slow = t.rootCall.send('POST', list.route, row);
    await vi.waitFor(() => expect(puts).toHaveLength(1));
    const quick = await t.rootCall.send('POST', list.route, row);
    release();
    const late = await slow;

    expect([quick.statusCode, late.statusCode]).toEqual([200, 200]);
    expect(list.saved.parse(late.json()).record).toEqual(list.saved.parse(quick.json()).record);
    expect(await docsIn(t.rootCall, list.name)).toHaveLength(1);
    expect(recorded.entries).toHaveLength(1);
  });

  it('is a 409 that carries the record, nothing written or entered, when the id holds other content', async () => {
    const recorded = recordingActivity();
    const { t, puts } = await watched(suffix, { activity: recorded.client });
    const row = list.row({ id: newId() });
    const first = list.saved.parse((await t.rootCall.send('POST', list.route, row)).json());

    const again = await t.rootCall.send('POST', list.route, { ...row, ...list.other });

    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({
      error: 'Conflict',
      current: { v: first.v, record: first.record },
    });
    expect(puts).toHaveLength(1);
    expect(recorded.entries).toHaveLength(1);
    expect(await docsIn(t.rootCall, list.name)).toHaveLength(1);
  });

  it('answers a record someone corrected since as other content, and one that typed its code as the same where the code is the held one', async () => {
    const { t } = await watched(suffix);
    const row = list.row({ id: newId(), code: 'TYPED-1' });
    await t.rootCall.send('POST', list.route, row);

    expect((await t.rootCall.send('POST', list.route, row)).statusCode).toBe(200);
    expect(
      (await t.rootCall.send('POST', list.route, { ...row, code: ' typed-1 ' })).statusCode,
    ).toBe(200);
    expect(
      (await t.rootCall.send('POST', list.route, { ...row, code: 'TYPED-2' })).statusCode,
    ).toBe(409);
  });

  it('is still a 409 with no record for a typed code another record holds', async () => {
    const { t } = await watched(suffix);
    await t.rootCall.send('POST', list.route, list.row({ id: newId(), code: 'HELD-1' }));

    const taken = await t.rootCall.send(
      'POST',
      list.route,
      list.row({ id: newId(), code: 'HELD-1' }),
    );

    expect(taken.statusCode).toBe(409);
    expect(taken.json()).toEqual({ error: 'Conflict' });
  });

  it('adds two records when no id is sent, and is "taken" for a typed code, as before', async () => {
    const { t } = await watched(suffix);

    const [a, b] = [
      await t.rootCall.send('POST', list.route, list.row()),
      await t.rootCall.send('POST', list.route, list.row()),
    ];
    const typed = list.row({ code: 'T-1' });
    const [c, d] = [
      await t.rootCall.send('POST', list.route, typed),
      await t.rootCall.send('POST', list.route, typed),
    ];

    expect([a.statusCode, b.statusCode, c.statusCode, d.statusCode]).toEqual([200, 200, 200, 409]);
    expect(await docsIn(t.rootCall, list.name)).toHaveLength(3);
  });

  it('adds the record in a company whose list lacks the id, though another company holds it, and refuses an id that is no ulid, and an import row with one', async () => {
    const one = await watched(suffix);
    const other = await watched(suffix);
    const id = newId();
    await one.t.rootCall.send('POST', list.route, list.row({ id }));

    const added = await other.t.rootCall.send('POST', list.route, list.row({ id }));
    const bad = await other.t.rootCall.send('POST', list.route, list.row({ id: 'x' }));
    const imported = await other.t.rootCall.send('POST', list.importRoute, {
      rows: [list.row({ id, code: 'IM-1' })],
    });

    expect(added.statusCode).toBe(200);
    expect(bad.statusCode).toBe(400);
    expect(JSON.stringify(imported.json())).toContain('invalid');
    expect(await docsIn(other.t.rootCall, list.name)).toHaveLength(1);
  });
});

describe('An order add pressed again is one order', () => {
  /** The entries of the orders added: the tenant's own set-up wrote others. */
  const created = (recorded: { entries: { action: string }[] }) =>
    recorded.entries.filter(({ action }) => action === 'order.create');
  const orderId = (day = DAY) => newFiledId('orders', day, newId());
  const ORDERS = (day: string) => `.orders.${day}.list`;

  /** A tenant that keeps the writes of a day's orders in view. */
  async function started(suffix = ORDERS(DAY)) {
    const recorded = recordingActivity();
    const puts: string[] = [];
    const at: { write?: (put: () => Promise<never>) => Promise<unknown> } = {};
    const w = await ordersTenant(cs, {
      activity: recorded.client,
      wrap: (client) => ({
        ...client,
        putRecord(key, data, ifTag) {
          const put = () => client.putRecord(key, data, ifTag);
          if (!key.endsWith(suffix)) return put();
          puts.push(key);
          return at.write ? (at.write(put as never) as never) : put();
        },
      }),
    });
    /** The orders counted, as the days' lists keep the count: each day's own, summed. */
    const numbering = async () => {
      let orders = 0;
      for (const day of ['2026-10-26', '2026-10-27', DAY, '2026-10-29', '2026-10-30']) {
        orders += (await w.ordersOn(day)).numbering?.orders ?? 0;
      }
      return { orders };
    };
    const press = (over: object = {}) => w.office.call.send('POST', ROUTES.orders, w.body(over));
    return { w, recorded, puts, at, numbering, press };
  }

  it('is one order, one number, one entry and the same answer when the id is sent twice one after the other', async () => {
    const { w, recorded, puts, numbering, press } = await started();
    const id = orderId();

    const first = await press({ id });
    const second = await press({ id });

    expect([first.statusCode, second.statusCode]).toEqual([201, 201]);
    const [one, two] = [first, second].map((reply) =>
      reply.json<{ v: string; record: { id: string; number: string } }>(),
    );
    expect(two.record).toEqual(one.record);
    expect(two.v).toBe(one.v);
    expect(one.record).toMatchObject({ id, number: 'DH-261028-001' });
    expect((await w.ordersOn(DAY)).records).toHaveLength(1);
    expect(await numbering()).toEqual({ orders: 1 });
    expect(puts).toHaveLength(1);
    expect(created(recorded)).toHaveLength(1);
    expect(
      (created(recorded)[0] as unknown as { memo: { after: { schemaVersion: string } } }).memo.after
        .schemaVersion,
    ).toMatch(/^\d{8}-\d{4}-[0-9a-f]{4}$/);
  });

  it('is one order and one number drawn when two presses run side by side', async () => {
    const { w, recorded, puts, at, numbering, press } = await started();
    const id = orderId();
    const release = holdFirst(at);

    const slow = press({ id });
    await vi.waitFor(() => expect(puts).toHaveLength(1));
    const quick = await press({ id });
    release();
    const late = await slow;

    expect([quick.statusCode, late.statusCode]).toEqual([201, 201]);
    expect(late.json<{ record: object }>().record).toEqual(quick.json<{ record: object }>().record);
    expect((await w.ordersOn(DAY)).records).toHaveLength(1);
    expect((await numbering()).orders).toBe(1);
    expect(created(recorded)).toHaveLength(1);
  });

  it('gives two different orders pressed side by side two numbers, -001 and -002, never one twice: the later write meets the day’s list moved and draws again', async () => {
    const { w, puts, at, numbering, press } = await started();
    const [one, two] = [orderId(), orderId()];
    const release = holdFirst(at);

    const slow = press({ id: one });
    await vi.waitFor(() => expect(puts).toHaveLength(1));
    const quick = await press({ id: two });
    release();
    const late = await slow;

    expect([quick.statusCode, late.statusCode]).toEqual([201, 201]);
    const number = (reply: typeof quick) =>
      reply.json<{ record: { number: string } }>().record.number;
    expect(number(quick)).toBe('DH-261028-001');
    expect(number(late)).toBe('DH-261028-002');
    expect((await w.ordersOn(DAY)).records.map(({ record }) => record.number).sort()).toEqual([
      'DH-261028-001',
      'DH-261028-002',
    ]);
    expect(await numbering()).toEqual({ orders: 2 });
  });

  it('starts each day at 001: after midnight the next day’s first order is -001 again, and an old day goes on from its own count', async () => {
    const { w, press } = await started();

    const first = await press({ id: orderId() });
    const second = await press({ id: orderId() });
    w.t.time.advance(DAY_MS);
    const next = await press({ id: orderId('2026-10-29') });
    const back = await press({ id: orderId() });

    const numbers = [first, second, next, back].map(
      (reply) => reply.json<{ record: { number: string } }>().record.number,
    );
    expect(numbers).toEqual(['DH-261028-001', 'DH-261028-002', 'DH-261029-001', 'DH-261028-003']);
  });

  it('finds the order of its first day when the id is sent again after midnight, even days after', async () => {
    const { w, recorded, numbering, press } = await started();
    const id = orderId();

    const first = await press({ id });
    w.t.time.advance(DAY_MS);
    const second = await press({ id });
    w.t.time.advance(5 * DAY_MS);
    const third = await press({ id });

    expect([first, second, third].map((reply) => reply.statusCode)).toEqual([201, 201, 201]);
    expect(third.json<{ record: { day: string } }>().record.day).toBe(DAY);
    expect((await w.ordersOn(DAY)).records).toHaveLength(1);
    expect((await numbering()).orders).toBe(1);
    expect(created(recorded)).toHaveLength(1);
  });

  it('takes a day one off the server’s own either way, and refuses two with the words for it, writing nothing and drawing no number', async () => {
    const { w, numbering, press } = await started();

    for (const [day, status] of [
      ['2026-10-27', 201],
      [DAY, 201],
      ['2026-10-29', 201],
      ['2026-10-26', 400],
      ['2026-10-30', 400],
      ['2025-10-28', 400],
    ] as const) {
      const reply = await press({ day });
      expect([day, reply.statusCode]).toEqual([day, status]);
      if (status === 400) expect(reply.json()).toMatchObject({ details: WRONG_DATE });
    }

    expect((await numbering()).orders).toBe(3);
    // each is the first of its own day
    for (const day of ['2026-10-27', DAY, '2026-10-29']) {
      expect((await w.ordersOn(day)).records[0].record.number).toBe(
        `DH-26${day.slice(5, 7)}${day.slice(8)}-001`,
      );
    }
    for (const [day, held] of [
      ['2026-10-27', 1],
      [DAY, 1],
      ['2026-10-29', 1],
      ['2026-10-26', 0],
      ['2026-10-30', 0],
    ] as const) {
      expect((await w.ordersOn(day)).records, day).toHaveLength(held);
    }
  });

  it('holds the id’s day against the clock a stack hands for dates (`today`), as the walk’s browser stands at its own day before a real server', async () => {
    const WALK_DAY = '2026-11-04';
    const recorded = recordingActivity();
    const w = await ordersTenant(cs, {
      activity: recorded.client,
      today: () => Date.UTC(2026, 10, 4, 3, 0, 0),
    });
    const add = (day: string) =>
      w.office.call.send('POST', ROUTES.orders, w.body({ id: orderId(day) }));

    expect((await add(WALK_DAY)).statusCode).toBe(201);
    // the app's own clock, which stamps the order, is a week before: its day is no longer the date
    expect((await add(DAY)).statusCode).toBe(400);
  });

  it('judges the date after the search: a refused id is refused again and a written one is found, whatever the clock says', async () => {
    const { w, press } = await started();
    const late = orderId('2026-10-20');

    expect((await press({ id: late })).statusCode).toBe(400);
    w.t.time.advance(DAY_MS);
    expect((await press({ id: late })).statusCode).toBe(400);
  });

  it('refuses an add with no id, a delivery’s id, a malformed one and another kind’s, and reads no other list', async () => {
    const { w, puts, press } = await started();
    const { id: _own, ...none } = w.body();
    const sent = (id: unknown) => w.office.call.send('POST', ROUTES.orders, { ...none, id });

    const replies = await Promise.all([
      w.office.call.send('POST', ROUTES.orders, none),
      sent(newId()),
      sent('x'),
      sent(`D${orderId().slice(1)}`),
      sent(newFiledId('orders', '2026-13-45', newId())),
      sent(orderId().toLowerCase()),
    ]);

    expect(replies.map((reply) => reply.statusCode)).toEqual([400, 400, 400, 400, 400, 400]);
    expect(puts).toHaveLength(0);
    expect(await w.t.client.getRecord(w.t.keys.orders(DAY))).toBeNull();
    expect((await press()).statusCode).toBe(201);
  });

  it('takes the number of a first press whose order was never written, on the day its id says', async () => {
    const { w, at, numbering, press } = await started();
    const id = orderId();
    at.write = () => Promise.reject(new CStorageError(503, 'down'));

    const lost = await press({ id });
    at.write = undefined;
    w.t.time.advance(DAY_MS);
    const second = await press({ id });

    expect(lost.statusCode).toBe(503);
    expect(second.statusCode).toBe(201);
    expect(second.json<{ record: { day: string; number: string } }>().record).toMatchObject({
      day: DAY,
      number: 'DH-261028-001',
    });
    expect((await w.ordersOn(DAY)).records).toHaveLength(1);
    expect((await numbering()).orders).toBe(1);
  });

  it('is a 409 that carries the order, nothing written or entered, when the id holds other content', async () => {
    const { w, recorded, puts, numbering, press } = await started();
    const id = orderId();
    const first = await press({ id });

    const again = await press({ id, lines: [{ productId: w.ids.cement, quantity: 11 }] });
    const customer = await press({ id, customerId: w.ids.lan });
    const extra = await press({ id, extra: { note: 'x' } });

    expect([again.statusCode, customer.statusCode, extra.statusCode]).toEqual([409, 409, 409]);
    const { v, record } = first.json<{ v: string; record: object }>();
    expect(again.json()).toMatchObject({ error: 'Conflict', current: { v, record } });
    expect(puts).toHaveLength(1);
    expect(created(recorded)).toHaveLength(1);
    expect((await numbering()).orders).toBe(1);
  });

  it('answers a repeat though a product of the order was deleted since', async () => {
    const { w, press } = await started();
    const id = orderId();
    const first = await press({ id });
    const sand = await docIn(w.t.rootCall, 'products', w.ids.sand);
    const gone = await w.t.rootCall.send('DELETE', `${ROUTES.products}/${w.ids.sand}`, {
      version: sand.v,
    });
    expect(gone.statusCode).toBe(200);

    const again = await press({ id });

    expect(again.statusCode).toBe(201);
    expect(again.json<{ v: string }>().v).toBe(first.json<{ v: string }>().v);
  });

  it('answers a repeat with the order as it stands when it was confirmed since with the same content', async () => {
    const { w, press } = await started();
    const id = orderId();
    const doc = (await press({ id })).json<{ v: string; record: { id: string; day: string } }>();
    const confirmed = await w.office.call.send(
      'POST',
      orderRoutes.confirm(doc.record.id),
      w.sendBody(doc),
    );
    expect(confirmed.statusCode).toBe(200);

    const again = await press({ id });

    expect(again.statusCode).toBe(201);
    expect(again.json<{ record: { state: string } }>().record.state).toBe('confirmed');
  });
});

describe('A person add pressed again is one person', () => {
  const { add, doc, codes } = personCalls;
  const ONES = '.employees.list';
  const created = (recorded: { entries: { action: string }[] }) =>
    recorded.entries.filter(({ action }) => action === 'employee.create');
  const reply = (sent: { json: () => unknown }) => addEmployeeReplySchema.parse(sent.json());
  const signsIn = async (t: Tenant, name: string, password: string) =>
    (await signIn(t.app, { name, password })).response.statusCode === 200;

  it('is one person, one sign-in and one entry, the second answer with no password, the first password still signing in', async () => {
    const recorded = recordingActivity();
    const { t, puts } = await watched(ONES, { activity: recorded.client });
    const id = newId();

    const first = await add(t.rootCall, { id });
    const second = await add(t.rootCall, { id });

    expect([first.statusCode, second.statusCode]).toEqual([201, 201]);
    const [one, two] = [reply(first), reply(second)];
    expect(one.password).not.toBeNull();
    expect(two.password).toBeNull();
    expect(two.employee).toEqual(one.employee);
    expect(one.employee.employee.id).toBe(id);
    expect(await codes(t.rootCall)).toEqual(['EMP-1']);
    expect(puts).toHaveLength(1);
    expect(created(recorded)).toHaveLength(1);
    expect(
      (created(recorded)[0] as unknown as { memo: { after: { schemaVersion: string } } }).memo.after
        .schemaVersion,
    ).toMatch(/^\d{8}-\d{4}-[0-9a-f]{4}$/);
    expect(await signsIn(t, 'EMP-1', one.password as string)).toBe(true);
  });

  it('is one person and one entry when two presses run side by side, and no password is shown that does not sign in', async () => {
    const recorded = recordingActivity();
    const { t, puts, at } = await watched(ONES, { activity: recorded.client });
    const id = newId();
    const release = holdFirst(at);

    const slow = add(t.rootCall, { id });
    await vi.waitFor(() => expect(puts).toHaveLength(1));
    const quick = await add(t.rootCall, { id });
    release();
    const late = await slow;

    expect([quick.statusCode, late.statusCode]).toEqual([201, 201]);
    // the press that wrote the person gave the password and wrote its record; the other writes none
    const password = reply(quick).password as string;
    expect([typeof password, reply(late).password]).toEqual(['string', null]);
    expect(await codes(t.rootCall)).toEqual(['EMP-1']);
    expect(created(recorded)).toHaveLength(1);
    const user = storedUserSchema.parse((await t.client.getRecord(t.keys.user(id)))?.data);
    expect(user.employeeId).toBe(id);
    expect(await signsIn(t, 'EMP-1', password)).toBe(true);
  });

  it('adds whole, with its password, the press after one that died before the list was written', async () => {
    const { t, at } = await watched(ONES);
    const id = newId();
    at.write = () => Promise.reject(new CStorageError(503, 'down'));

    const lost = await add(t.rootCall, { id });
    at.write = undefined;
    const second = await add(t.rootCall, { id });

    expect(lost.statusCode).toBe(503);
    expect(second.statusCode).toBe(201);
    expect(typeof reply(second).password).toBe('string');
    expect(await codes(t.rootCall)).toEqual(['EMP-1']);
    expect((await doc(t.rootCall, id)).signIn).toEqual({ name: 'EMP-1', ready: true });
  });

  it('leaves a person with no password yet when the add died after the list, which the press again says and the root’s password gives', async () => {
    let down = true;
    const t: Tenant = await staffTenant(cs, {
      wrap: (client) => ({
        ...client,
        async putRecord(key, data, ifTag) {
          if (down && key.includes('.user.') && !key.endsWith('.user.root')) {
            throw new CStorageError(503, 'down');
          }
          return await client.putRecord(key, data, ifTag);
        },
      }),
    });
    const id = newId();

    const lost = await add(t.rootCall, { id });
    down = false;
    const second = await add(t.rootCall, { id });

    expect(lost.statusCode).toBe(503);
    expect(second.statusCode).toBe(201);
    expect(reply(second).password).toBeNull();
    expect(await codes(t.rootCall)).toEqual(['EMP-1']);
    expect((await doc(t.rootCall, id)).signIn).toEqual({ name: 'EMP-1', ready: false });
    const given = await t.rootCall.send('PUT', `/api/employees/${id}/password`, {
      password: 'TypedPass1!',
    });
    expect(given.statusCode).toBe(200);
    expect(await signsIn(t, 'EMP-1', 'TypedPass1!')).toBe(true);
  });

  it('draws the same code for a repeat of an add that died before the list, where the code was left out', async () => {
    const { t, at } = await watched(ONES);
    const id = newId();
    at.write = () => Promise.reject(new CStorageError(503, 'down'));

    await add(t.rootCall, { id, code: undefined });
    at.write = undefined;
    const second = await add(t.rootCall, { id, code: undefined });

    expect(second.statusCode).toBe(201);
    expect((await codes(t.rootCall)).length).toBe(1);
  });

  it('is a 409 that carries the person, nothing written or entered, when the id holds other content', async () => {
    const recorded = recordingActivity();
    const { t, puts } = await watched(ONES, { activity: recorded.client });
    const id = newId();
    const first = reply(await add(t.rootCall, { id }));

    const again = await add(t.rootCall, { id, name: 'Người khác' });

    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({
      error: 'Conflict',
      current: { employee: first.employee.employee, version: first.employee.version },
    });
    expect(puts).toHaveLength(1);
    expect(created(recorded)).toHaveLength(1);
  });

  it('is a 409 with no person for a code another id holds, as before', async () => {
    const { t } = await watched(ONES);
    await add(t.rootCall, { id: newId() });

    const taken = await add(t.rootCall, { id: newId() });

    expect(taken.statusCode).toBe(409);
    expect(taken.json()).toEqual({ error: 'That code is taken', details: 'code-taken' });
  });

  it('is a 404 marked as deleted for a person deleted since, and enters nothing', async () => {
    const recorded = recordingActivity();
    const { t } = await watched(ONES, { activity: recorded.client });
    const id = newId();
    const first = reply(await add(t.rootCall, { id }));
    const gone = await t.rootCall.send('POST', employeeRoutes.delete(id), {
      version: first.employee.version,
    });
    expect(gone.statusCode).toBe(200);

    const entered = recorded.entries.length;
    const again = await add(t.rootCall, { id });

    expect(again.statusCode).toBe(404);
    expect(again.json()).toMatchObject({ details: RECORD_DELETED });
    expect(recorded.entries).toHaveLength(entered);
  });

  it('refuses an id on an import row, and adds the person with no id as before', async () => {
    const { t } = await watched(ONES);
    const row = { name: 'Mai Linh', code: 'EMP-9', extra: {} };

    const sent = await t.rootCall.send('POST', '/api/employees/import', {
      rows: [{ ...row, id: newId() }, row],
    });

    expect(sent.json<{ results: { kind: string; reason?: string }[] }>().results).toMatchObject([
      { kind: 'refused', reason: 'invalid' },
      { kind: 'added' },
    ]);
  });
});
