import {
  clientStaffSetupReplySchema,
  clientStaffSetupRoute,
  idSchema,
  recordKeys,
  settingsShownSchema,
  staffSetupDocSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { recordingActivity } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { joinedOperator } from '../../tests/operator';
import { personCalls, staffTenant } from '../../tests/staff';
import { seedTenant, withAuth } from '../../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const unit = (name: string, permissions: object = {}) => ({ name, permissions, extra: {} });
const licence = {
  key: 'licence',
  label: { vi: 'Bằng lái', en: 'Licence' },
  kind: 'text',
  options: [],
  inList: true,
};

/** A company with its root signed in, an operator signed in, and the calls to its staff setup. */
async function setup(options: Parameters<typeof staffTenant>[1] = {}) {
  const t = await staffTenant(cs, options);
  // The operator's routes carry no client's code: the app itself, not the scoped one.
  const op = await joinedOperator({ ...t, app: t.app.app });
  const call = (code = t.code, headers: Record<string, string> = withAuth(op.authId)) =>
    t.app.app.inject({ method: 'GET', url: clientStaffSetupRoute(code), headers });
  const put = (
    payload: unknown,
    code = t.code,
    headers: Record<string, string> = withAuth(op.authId),
  ) =>
    t.app.app.inject({
      method: 'PUT',
      url: clientStaffSetupRoute(code),
      headers,
      payload: payload as object,
    });
  const read = async (code = t.code) =>
    clientStaffSetupReplySchema.parse((await call(code)).json());
  /** A save of the stored setup with `next` over it, over the version read. */
  const save = async (next: object) => {
    const was = await read();
    return put({ setup: { ...was.setup, ...next }, version: was.version });
  };
  const records = async () =>
    (await t.client.listRecords('tenant.')).records.map((r) => `${r.key}@${r.tag}`).sort();
  return { ...t, op, call, put, read, save, records };
}

describe('credo’s operator reads a client’s staff setup', () => {
  it('reads the setup with its version, credo’s switches over it, and the working people in each unit, never a person', async () => {
    const t = await setup();
    const seeded = await t.setup({
      departments: [unit('Sales'), unit('Shops')],
      positions: [unit('Clerk')],
    });
    const [sales, shops] = seeded.setup.departments;
    const [clerk] = seeded.setup.positions;
    await personCalls.added(t.rootCall, {
      code: 'EMP-1',
      departmentId: sales.id,
      positionId: clerk.id,
    });
    await personCalls.added(t.rootCall, { code: 'EMP-2', departmentId: sales.id });
    const left = await personCalls.added(t.rootCall, {
      code: 'EMP-3',
      departmentId: shops.id,
      positionId: clerk.id,
    });
    await t.rootCall.send('POST', `/api/employees/${left.employee.employee.id}/archive`, {
      version: left.employee.version,
    });
    await t.switches({ avatar: true });
    const recordsBefore = await t.records();

    const reply = await t.call();

    expect(reply.statusCode).toBe(200);
    const doc = clientStaffSetupReplySchema.parse(reply.json());
    const root = staffSetupDocSchema.parse((await t.rootCall.get('/api/staff-setup')).json());
    expect({ setup: doc.setup, version: doc.version }).toEqual(root);
    expect(doc.setup.fields?.avatar).toBe(true);
    expect(doc.people).toEqual({
      departments: { [sales.id]: 2 },
      positions: { [clerk.id]: 1 },
    });
    expect(JSON.stringify(doc)).not.toContain('Mai Linh');
    expect(await t.records()).toEqual(recordsBefore);
  });

  it('reads a client that never saved a setup as an empty one with no version and no people', async () => {
    const t = await setup();

    const empty = await t.read();
    expect(empty.setup).toMatchObject({ departments: [], positions: [] });
    expect({ version: empty.version, people: empty.people }).toEqual({
      version: '',
      people: { departments: {}, positions: {} },
    });
  });

  it('reads the client the code names and never another’s: two clients, each its own setup', async () => {
    const t = await setup();
    await t.setup({ departments: [unit('Sales')] });
    await seedTenant(t.client, 'hoa-sen');
    const other = await t.client.getRecord(recordKeys.tenant(await idOf(t, 'hoa-sen')).staffSetup);
    expect(other).toBeNull();

    expect((await t.read()).setup.departments.map((d) => d.name)).toEqual(['Sales']);
    expect((await t.read('hoa-sen')).setup.departments).toEqual([]);
  });

  it('is a 401 without an operator’s session or with a client root’s, a 400 for a bad code, a 404 for an unknown client', async () => {
    const t = await setup();

    for (const headers of [{}, withAuth('not-a-handle'), withAuth(t.root)]) {
      expect((await t.call(t.code, headers)).statusCode).toBe(401);
    }
    expect((await t.call('Not A Code')).statusCode).toBe(400);
    expect((await t.call('nobody-here')).statusCode).toBe(404);
  });

  it('is a 409 while the client moves', async () => {
    const t = await setup();
    await moving(t);

    expect((await t.call()).statusCode).toBe(409);
  });
});

/** The id a seeded client's code names. */
async function idOf(t: Awaited<ReturnType<typeof setup>>, code: string) {
  const line = await t.client.getRecord(recordKeys.client(code));
  return (line?.data as { id: string }).id;
}

/** The client's line marked as moving. */
async function moving(t: Awaited<ReturnType<typeof setup>>) {
  const line = await t.client.getRecord(recordKeys.client(t.code));
  await t.client.putRecord(
    recordKeys.client(t.code),
    { ...(line?.data as object), move: { form: 'copying', to: 'zz', markedAt: 1 } },
    line?.tag ?? null,
  );
}

describe('A client’s setup stored without the mark is written back upgraded at the operator’s first read', () => {
  it('refuses a save over the old tag with the setup as it is, 409, and saves one over the version served', async () => {
    const t = await setup();
    const old = {
      departments: [
        {
          id: newId(),
          name: 'Kho',
          permissions: { 'orders.canEdit': true },
          extra: {},
        },
      ],
      positions: [],
      extra: {},
    };
    await t.client.putRecord(t.keys.staffSetup, old);
    const oldTag = (await t.client.getRecord(t.keys.staffSetup))!.tag;

    const read = await t.read();
    expect(read.version).not.toBe(oldTag);
    expect(read.setup.departments[0]?.permissions).toMatchObject({
      'orders.canEdit': true,
      'customers.canEdit': true,
    });
    const stored = await t.client.getRecord(t.keys.staffSetup);
    expect(stored?.data).toMatchObject({ catalogue: 2 });

    const stale = await t.put({ setup: old, version: oldTag });
    expect(stale.statusCode).toBe(409);
    expect(await t.client.getRecord(t.keys.staffSetup)).toEqual(stored);

    const fresh = await t.put({ setup: read.setup, version: read.version });
    expect(fresh.statusCode).toBe(200);
  });
});

describe('credo’s operator saves a client’s staff setup', () => {
  it('saves a new department and a position’s permission, and the root reads them at GET /api/staff-setup', async () => {
    const t = await setup();
    const was = await t.read();

    const saved = await t.put({
      setup: {
        ...was.setup,
        departments: [unit('Sales')],
        positions: [unit('Lead', { 'staff.canView': true })],
        customFields: [licence],
        numbering: { prefix: 'ACME', digits: 3 },
      },
      version: was.version,
    });

    expect(saved.statusCode).toBe(200);
    const doc = clientStaffSetupReplySchema.parse(saved.json());
    expect(idSchema.safeParse(doc.setup.departments[0]?.id).success).toBe(true);
    expect(doc.setup.positions[0]?.permissions).toEqual({ 'staff.canView': true });
    expect(doc.people).toEqual({ departments: {}, positions: {} });
    const root = staffSetupDocSchema.parse((await t.rootCall.get('/api/staff-setup')).json());
    expect({ setup: doc.setup, version: doc.version }).toEqual(root);
    expect(root.setup.customFields?.map((f) => f.key)).toEqual(['licence']);
  });

  it('saves the operator’s setup while credo shows the company no Staff group', async () => {
    const t = await setup();
    expect(
      await t.client.putRecord(
        t.keys.settingsShown,
        settingsShownSchema.parse({ staff: false }),
        null,
      ),
    ).not.toBe('moved');
    const was = await t.read();

    const saved = await t.put({
      setup: { ...was.setup, departments: [unit('Sales')] },
      version: was.version,
    });

    expect(saved.statusCode).toBe(200);
    expect(clientStaffSetupReplySchema.parse(saved.json()).setup.departments[0]?.name).toBe(
      'Sales',
    );
  });

  it('refuses a unit removed while someone works in it, an id the client never had and an own field keyed as a personal item, 400, writing nothing; credo’s switches stay as stored whatever is sent', async () => {
    const t = await setup();
    const first = await t.setup({ departments: [unit('Sales')], positions: [unit('Clerk')] });
    const [sales] = first.setup.departments;
    await personCalls.added(t.rootCall, { code: 'EMP-1', departmentId: sales.id });
    await t.switches({ avatar: true });
    const was = await t.read();
    const recordsBefore = await t.records();

    const bodies = [
      { ...was.setup, departments: [] },
      { ...was.setup, positions: [{ ...unit('Ghost'), id: newId() }] },
      { ...was.setup, customFields: [{ ...licence, key: 'address' }] },
    ];
    for (const setup of bodies) {
      const refused = await t.put({ setup, version: was.version });
      expect(refused.statusCode, JSON.stringify(setup)).toBe(400);
    }
    expect(await t.records()).toEqual(recordsBefore);

    const sent = await t.put({
      setup: { ...was.setup, fields: { ...was.setup.fields, avatar: false } },
      version: was.version,
    });
    expect(sent.statusCode).toBe(200);
    expect(clientStaffSetupReplySchema.parse(sent.json()).setup.fields).toMatchObject({
      avatar: true,
    });
  });

  it('refuses a department name or a position name held twice, 400 naming the part and the name, writing nothing; a department and a position may share one', async () => {
    const t = await setup();
    const was = await t.read();
    const recordsBefore = await t.records();
    for (const [part, name, body] of [
      ['departments', 'Sales', { departments: [unit('Sales'), unit('Sales')], positions: [] }],
      ['positions', 'Clerk', { departments: [], positions: [unit('Clerk'), unit('Clerk')] }],
    ] as const) {
      const refused = await t.put({ setup: { ...was.setup, ...body }, version: was.version });
      expect(refused.statusCode).toBe(400);
      expect(refused.body).toContain(part);
      expect(refused.body).toContain(name);
    }
    expect(await t.records()).toEqual(recordsBefore);
    const shared = await t.put({
      setup: { ...was.setup, departments: [unit('Sales')], positions: [unit('Sales')] },
      version: was.version,
    });
    expect(shared.statusCode).toBe(200);
  });

  it('is a 409 holding the setup now for an old version, writes nothing, and the next save over that version lands', async () => {
    const t = await setup();
    const first = await t.read();
    const second = clientStaffSetupReplySchema.parse(
      (await t.save({ departments: [unit('Sales')] })).json(),
    );
    const recordsBefore = await t.records();

    const late = await t.put({ setup: first.setup, version: first.version });

    expect(late.statusCode).toBe(409);
    expect(late.json<{ current: { version: string } }>().current.version).toBe(second.version);
    expect(await t.records()).toEqual(recordsBefore);
    const next = await t.put({
      setup: { ...second.setup, departments: [unit('Shops')] },
      version: second.version,
    });
    expect(next.statusCode).toBe(200);
  });

  it('is a 401 without an operator’s session or with a client root’s, a 400 for a bad code or body, a 404 for an unknown client, a 409 while it moves, before the body is read', async () => {
    const t = await setup();
    const was = await t.read();
    const body = { setup: was.setup, version: was.version };

    for (const headers of [{}, withAuth('not-a-handle'), withAuth(t.root)]) {
      expect((await t.put(body, t.code, headers)).statusCode).toBe(401);
    }
    expect((await t.put(body, 'Not A Code')).statusCode).toBe(400);
    expect((await t.put(body, 'nobody-here')).statusCode).toBe(404);
    expect((await t.put({ nonsense: true })).statusCode).toBe(400);
    await moving(t);
    expect((await t.put({ nonsense: true })).statusCode).toBe(409);
  });

  it('writes one entry a save: the operator, the client, setup as its record, the setup before and after; a refused one is logged refused', async () => {
    const recorded = recordingActivity();
    const t = await setup({ activity: recorded.client });
    const was = await t.read();
    const start = recorded.entries.length;

    await t.put({
      setup: { ...was.setup, departments: [{ ...unit('Sales'), id: 'x' }] },
      version: was.version,
    });
    const refused = recorded.entries.slice(start);
    await t.put({ setup: { ...was.setup, departments: [unit('Sales')] }, version: was.version });
    const saved = recorded.entries.slice(start + refused.length);

    expect(refused).toHaveLength(1);
    expect(refused[0]).toMatchObject({ action: 'client.staffSetup', memo: { outcome: 'refused' } });
    expect(refused[0]?.memo).not.toHaveProperty('after');
    expect(saved).toHaveLength(1);
    expect(saved[0]?.actorId).toMatch(/^operator\./);
    expect(saved[0]).toMatchObject({
      action: 'client.staffSetup',
      clientId: t.id,
      targetId: 'setup',
      memo: { outcome: 'saved' },
    });
    expect(saved[0]?.memo).toHaveProperty('before');
    expect(saved[0]?.memo).toHaveProperty('after');
  });
});
