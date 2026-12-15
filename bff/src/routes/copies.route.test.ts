import {
  addDays,
  closeRequestFor,
  driverDay,
  reconciliationRoutes,
  reconciliationSchema,
  COPIES_ROUTE,
  type CopiesRequest,
  copiesReplySchema,
  copyRoute,
  type CStorageClient,
  customersCopySchema,
  dayCopy,
  type HeldCopies,
  PAGE_FORMS_HEADER,
  pageForms,
  productsCopySchema,
  recordKeys,
  type StaffCopy,
  staffCopySchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { putInList } from '../../tests/lists';
import { personCalls, staffTenant } from '../../tests/staff';
import { DAY, deliverWithPhoto, ordersTenant } from '../../tests/orders';
import { DAY_MS, signIn, withAuth } from '../../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Tenant = Awaited<ReturnType<typeof staffTenant>>;
type Call = Tenant['rootCall'];

const SCHEMAS = {
  staff: staffCopySchema,
  customers: customersCopySchema,
  products: productsCopySchema,
};
const KINDS = ['staff', 'customers', 'products'] as const;

/** Every copy as a device that has just read them holds it: its kind with its version. */
async function heldBy(call: Call) {
  const held: HeldCopies = {};
  for (const kind of KINDS) {
    const reply = await call.get(copyRoute(kind));
    expect(reply.statusCode).toBe(200);
    held[kind] = SCHEMAS[kind].parse(reply.json()).version;
  }
  return held;
}

/** What a device that holds `held` is told. */
async function told(call: Call, held: HeldCopies, more: Partial<CopiesRequest> = {}) {
  const reply = await call.send('POST', COPIES_ROUTE, { held, ...more });
  expect(reply.statusCode).toBe(200);
  return copiesReplySchema.parse(reply.json());
}
/** The copies it is sent, by name. */
const moved = async (call: Call, held: HeldCopies) => Object.keys((await told(call, held)).moved);

const customer = () => ({ id: newId(), code: 'KH-1', name: 'Mai Linh', extra: {} });

describe('The minute’s answer says the back end’s build to a page that sent its forms', () => {
  it('carries `build` for a call with the page’s forms header and none for a call without it', async () => {
    const t = await staffTenant(cs, { build: 'build-0042' });
    const authId = (await signIn(t.app)).body.authId;
    const ask = async (extra: Record<string, string>) => {
      const reply = await t.app.inject({
        method: 'POST',
        url: COPIES_ROUTE,
        headers: { ...withAuth(authId), ...extra },
        payload: { held: { customers: '' } },
      });
      expect(reply.statusCode).toBe(200);
      return reply.json<object>();
    };
    expect(await ask({ [PAGE_FORMS_HEADER]: pageForms() })).toMatchObject({ build: 'build-0042' });
    expect(await ask({})).not.toHaveProperty('build');
  });
});

describe('A device reads in one call which of the copies it holds moved', () => {
  it('names none while nothing changed, then the one that did, whoever asks; a copy not held is not named', async () => {
    const t = await staffTenant(cs);
    const manager = await t.staff('MANAGER', { own: { 'staff.canView': true } });
    const calls = [t.rootCall, manager.call];
    for (const call of calls) {
      // neither list has been written: each is held at no version, and stands
      const held = await heldBy(call);
      expect(held).toMatchObject({ customers: '', products: '' });
      expect(await moved(call, held)).toEqual([]);
    }

    await putInList(t.client, t.id, 'customers', customer());
    for (const call of calls) {
      const held = await heldBy(call);
      expect(await moved(call, held)).toEqual([]);
      expect(await moved(call, { ...held, customers: '' })).toEqual(['customers']);
      const { staff, products } = held;
      expect(await moved(call, { staff, products })).toEqual([]);
    }
  });

  it('names the staff copy after each change to what it is made from: a person, a sign-in, the setup, the switches, the sign-in methods', async () => {
    const t = await staffTenant(cs);
    const { id } = (await personCalls.added(t.rootCall)).employee.employee;
    const changes: (() => Promise<unknown>)[] = [
      () => personCalls.added(t.rootCall, { code: 'EMP-2' }),
      () => t.rootCall.send('PUT', `/api/employees/${id}/password`, { password: 'TypedPass1!' }),
      () => t.setup({ departments: [{ name: 'Sales', permissions: {}, extra: {} }] }),
      () => t.switches({ avatar: true }),
      () => t.methods({ qr: false }),
    ];
    for (const change of changes) {
      const held = await heldBy(t.rootCall);
      expect(await moved(t.rootCall, held)).toEqual([]);
      await change();
      expect(await moved(t.rootCall, held)).toEqual(['staff']);
    }
  });

  it('says who the person is now, as `me` does: a right taken away is gone from the next answer, though the device holds none of the copies that moved', async () => {
    const t = await staffTenant(cs);
    const manager = await t.staff('MANAGER', { department: { 'staff.canView': true } });
    const { customers } = await heldBy(manager.call);
    const me = async () => (await manager.call.get('/api/auth/me')).json<{ user: object }>().user;
    const before = await told(manager.call, { customers });
    expect(before).toEqual({ moved: {}, left: [], failed: [], user: await me() });
    expect(before.user.permissions['staff.canView']).toBe(true);
    const { departments } = (await t.setup({})).setup;
    await t.setup({ departments: departments.map((one) => ({ ...one, permissions: {} })) });

    const after = await told(manager.call, { customers });
    expect(after).toEqual({ moved: {}, left: [], failed: [], user: await me() });
    expect(after.user.permissions['staff.canView']).toBe(false);
    // and the server refuses what they may no longer do at their next call
    expect((await manager.call.get('/api/staff-setup')).statusCode).toBe(403);
  });

  it('brings each that moved whole, as its own route sends it, beside one it holds none of; a copy that stands is not sent', async () => {
    const t = await staffTenant(cs);
    await personCalls.added(t.rootCall);
    await putInList(t.client, t.id, 'customers', customer());
    const { products } = await heldBy(t.rootCall);
    const day = dayCopy('orders', '2026-12-13');

    const reply = await told(t.rootCall, { staff: null, customers: '', products, [day]: null });

    const alone = async (kind: 'staff' | 'customers') => {
      const { version, data } = (await t.rootCall.get(copyRoute(kind))).json<StaffCopy>() as {
        version: string;
        data: object;
      };
      return { version, data };
    };
    expect(reply.moved).toEqual({
      staff: await alone('staff'),
      customers: await alone('customers'),
      [day]: { version: '', data: { records: [] } },
    });
    expect(reply.left).toEqual([]);
  });

  it('names a day’s closed days only once a driver’s day is closed, then brings them whole', async () => {
    const w = await ordersTenant(cs);
    const driver = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
    const closedDays = dayCopy('closed-days', DAY);
    const deliveries = dayCopy('deliveries', DAY);
    const first = await told(w.office.call, { [closedDays]: null, [deliveries]: null });
    const held = {
      [closedDays]: first.moved[closedDays]!.version,
      [deliveries]: first.moved[deliveries]!.version,
    };
    // nothing is closed yet: the copy stands
    expect(await moved(w.office.call, held)).toEqual([]);

    const sent = await w.confirmed(await w.made(), driver);
    const request = await w.requestDoc(DAY, sent.record.request!.id, driver.call);
    expect((await deliverWithPhoto(driver.call, request.record.id, request.v)).statusCode).toBe(
      200,
    );
    const day = (await w.deliveriesOn(DAY)).records.map(({ record }) => record);
    const closing = await w.office.call.send(
      'POST',
      reconciliationRoutes.close(DAY, driver.employee.id),
      closeRequestFor(driverDay(day, driver.employee.id), 0),
    );
    expect(closing.statusCode).toBe(200);

    const after = await told(w.office.call, held);
    expect(Object.keys(after.moved)).toContain(closedDays);
    expect(
      (after.moved[closedDays]!.data as { records: { record: { id: string } }[] }).records.map(
        ({ record }) => record.id,
      ),
    ).toEqual([reconciliationSchema.parse(closing.json()).id]);
    // the close wrote the day's deliveries too, so that copy moved with it
    expect(Object.keys(after.moved)).toContain(deliveries);
  });

  it('names one it could not read and answers the others, whole; the log has the fault by the copy’s name and nothing the list holds', async () => {
    const lines: string[] = [];
    const t = await staffTenant(cs, {
      logger: { stream: { write: (line: string) => void lines.push(line) } },
    });
    await personCalls.added(t.rootCall);
    await t.client.putRecord(t.keys.customers, { records: [{ v: newId(), record: 'Mai Linh' }] });
    const day = dayCopy('orders', '2026-12-13');

    const reply = await told(t.rootCall, { customers: null, staff: null, [day]: null });

    expect(Object.keys(reply.moved)).toEqual(['staff', day]);
    expect(reply).toMatchObject({ left: [], failed: ['customers'] });
    const faults = lines.filter((line) => line.includes('a copy could not be read'));
    expect(faults).toHaveLength(1);
    expect(JSON.parse(faults[0])).toMatchObject({ level: 50, copy: 'customers' });
    expect(lines.join('')).not.toContain('Mai Linh');
  });

  it('reads every tag in one call to the store, the settings record once for the staff’s version and no list, on top of what the sign-in reads', async () => {
    const asked: string[] = [];
    const t = await staffTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        getRecord: (key) => (asked.push('record'), client.getRecord(key)),
        listRecords: (prefix, after) => (asked.push('list'), client.listRecords(prefix, after)),
        tags: (names) => (asked.push('tags'), client.tags(names)),
      }),
    });
    const held = await heldBy(t.rootCall);
    asked.length = 0;
    await personCalls.me(t, t.root);
    const signedIn = [...asked];
    asked.length = 0;

    await moved(t.rootCall, held);

    // A root has read no setup of her own at the sign-in, so the staff's copy reads it: one record.
    expect(asked).toEqual([...signedIn, 'tags', 'record']);
  });

  it('reads the settings record once for a staff member, the guard’s read handed on to the copy', async () => {
    let reads = 0;
    const t = await staffTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        getRecord: (key) => (key.endsWith('.settings') && (reads += 1), client.getRecord(key)),
      }),
    });
    const clerk = await t.staff('CLERK', { own: { 'staff.canView': true } });
    reads = 0;

    expect(Object.keys((await told(clerk.call, { staff: null })).moved)).toEqual(['staff']);

    expect(reads).toBe(1);
  });

  it('is a 401 to no one signed in, and a 400 to a body that holds no copy, one no list has, another company’s, or a version that is none, none of which reaches the store', async () => {
    const asked: string[] = [];
    const t = await staffTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        tags: (names) => (asked.push(...names), client.tags(names)),
      }),
    });
    asked.length = 0;
    const nobody = t.as('nobody').send('POST', COPIES_ROUTE, { held: { customers: '' } });
    expect((await nobody).statusCode).toBe(401);
    // and no one signed in is told nothing of a body that is wrong, however much it holds
    const held = Object.fromEntries(
      Array.from({ length: 20_000 }, (_, n) => [`no list has this name ${n}`, '']),
    );
    for (const body of [{ held }, { held: {}, renew: true }, {}, undefined]) {
      const reply = await t.as('nobody').send('POST', COPIES_ROUTE, body);
      expect(reply.statusCode).toBe(401);
      expect(reply.json()).toEqual({ error: 'Unauthorized' });
    }
    for (const body of [
      {},
      { held: {} },
      { held: { orders: '' } },
      { held: { deliveries: '' } },
      { held: { 'deliveries/2026-02-30': '' } },
      { held: { 'staff/2026-12-13': '' } },
      { held: { [recordKeys.tenant(newId()).customers]: null } },
      { held: { 'beta/customers': null } },
      {
        held: Object.fromEntries(
          Array.from({ length: 61 }, (_, n) => [
            dayCopy('deliveries', addDays('2026-12-13', -n)),
            '',
          ]),
        ),
      },
      { held: { staff: 'nothing' } },
      { held: { customers: '' }, other: 1 },
      { held: { customers: '' }, renew: true },
    ]) {
      const reply = await t.rootCall.send('POST', COPIES_ROUTE, body);
      expect(reply.statusCode, JSON.stringify(body)).toBe(400);
    }
    expect(asked).toEqual([]);
  });
});

describe('What the app asks by itself does not keep a session alive', () => {
  it('a session in its last three days, asked for a hundred times by the app, ends at its time; a person’s own opening of a list renews it', async () => {
    const t = await staffTenant(cs);
    const other = (await t.staff('MANAGER')).call;
    t.time.advance(5 * DAY_MS);
    const held: HeldCopies = { customers: '' };
    for (let at = 0; at < 100; at += 1) await told(t.rootCall, held, { renew: false });
    await told(other, held);

    t.time.advance(2 * DAY_MS);

    const asks = (call: Call) => call.send('POST', COPIES_ROUTE, { held, renew: false });
    expect((await asks(t.rootCall)).statusCode).toBe(401);
    expect((await asks(other)).statusCode).toBe(200);
  });
});
