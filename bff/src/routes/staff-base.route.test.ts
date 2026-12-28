import {
  addEmployeeReplySchema,
  baseSetup,
  employeeRoutes,
  IMPORT_ROUTE,
  PERMISSIONS,
  type PermissionLayer,
  resolvePermissions,
  signInRoutes,
  type StaffSetup,
} from '@credo/shared';
import { partOf, putPart } from '../../tests/settings';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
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
type Call = Tenant['rootCall'];

const ALL = Object.fromEntries(PERMISSIONS.map((id) => [id, true]));
const NONE = Object.fromEntries(PERMISSIONS.map((id) => [id, false]));
const unit = (name: string, permissions: PermissionLayer = {}) => ({
  name,
  permissions,
  extra: {},
});

/** What `baseSetup` stores: every right ticked but recording payments, seeing personal items and
 * arranging delivery routes. */
const STARTING = {
  ...ALL,
  'payments.canEdit': false,
  'staff.canSeePersonal': false,
  'deliveries.canArrange': false,
};

/** A company made as the operator makes one: the starting layer stored, no department. */
async function newCompany() {
  const t = await staffTenant(cs);
  const setup = baseSetup();
  await putPart(t.client, t.id, 'staff-setup', setup);
  return t;
}
const storedRaw = async (t: Tenant) =>
  (await partOf(t.client, t.id, 'staff-setup'))?.record as Pick<StaffSetup, 'base' | 'extra'>;
const served = async (call: Call) =>
  (await call.get('/api/staff-setup')).json<{ setup: StaffSetup; version: string }>();
const save = (call: Call, version: string, setup: object) =>
  call.send('PUT', '/api/staff-setup', { version, setup });
const added = async (call: Call, over: object = {}) => {
  const reply = await call.send('POST', '/api/employees', { name: 'Tuấn', extra: {}, ...over });
  expect(reply.statusCode).toBe(201);
  return addEmployeeReplySchema.parse(reply.json());
};
const meOf = async (t: Tenant, authId: string) =>
  resolvePermissions([
    (await t.as(authId).get('/api/auth/me')).json<{ user: { permissions: PermissionLayer } }>().user
      .permissions,
  ]);
const permissionsOf = async (t: Tenant, code: string, password: string) =>
  await meOf(t, (await signIn(t.app, { name: code, password })).body.authId);

describe('A company that exists holds no layer and everybody keeps the rights they have', () => {
  it('resolves each person exactly as the three layers give, and a person in no department holds nothing', async () => {
    const t = await staffTenant(cs);
    const dept = { 'orders.canView': true, 'orders.canEdit': true };
    const position = { 'orders.canEdit': false, 'customers.canView': true };
    const own = { 'customers.canView': false, 'products.canView': true };
    const mixed = await t.staff('MIXED', { department: dept, position, own });
    const bare = await t.staff('BARE');
    const stray = await t.staff('STRAY', {}, { department: null, position: null });
    const expected = resolvePermissions([dept, position, own]);
    expect(await meOf(t, mixed.authId)).toEqual(expected);
    expect(await meOf(t, bare.authId)).toEqual(NONE);
    expect(await meOf(t, stray.authId)).toEqual(NONE);
    expect((await served(t.rootCall)).setup.base).toBeUndefined();
    expect((await storedRaw(t)).base).toBeUndefined();
  });
});

describe('A new company has the layer, and a person in no department holds every right but payments, personal items, delivery routes and the owner’s acts', () => {
  it('is stored whole, a field of the setup, and served as it is', async () => {
    const t = await newCompany();
    expect(await storedRaw(t)).toMatchObject({ base: STARTING, extra: {} });
    const read = await served(t.rootCall);
    expect(read.setup.base).toEqual(STARTING);
    expect(read.setup.extra).toEqual({});
    expect(read.setup.departments).toEqual([]);
    expect(read.setup.positions).toEqual([]);
  });

  it('gives a person added by name alone every right but payments, personal items and delivery routes, a place in the drivers’ list, and none of the owner’s acts', async () => {
    const t = await newCompany();
    const reply = await added(t.rootCall, { code: 'TUAN' });
    expect(reply.employee.employee.department).toBeNull();
    const session = await signIn(t.app, { name: 'TUAN', password: reply.password as string });
    expect(await meOf(t, session.body.authId)).toEqual(STARTING);
    const member = t.as(session.body.authId);
    expect(await personCalls.drivers(member)).toContain('TUAN');
    const id = reply.employee.employee.id;
    const doc = await personCalls.doc(member, id);
    const refused = [
      member.send('PUT', `/api/employees/${id}`, {
        version: doc.version,
        name: 'Tuấn',
        extra: {},
        permissions: { 'orders.canView': false },
      }),
      member.send('PUT', employeeRoutes.password(id), {}),
      member.send('POST', employeeRoutes.delete(id), {}),
      member.send('POST', IMPORT_ROUTE, { rows: [] }),
      member.send('POST', signInRoutes.issueQr(id), {}),
      member.send('POST', signInRoutes.issueInvite(id), {}),
    ];
    for (const call of refused) expect((await call).statusCode).toBe(403);
  });

  it('lets each later layer take a right away: the department, the position, the person', async () => {
    const t = await newCompany();
    await t.setup({
      departments: [unit('Kho', { 'orders.canView': false })],
      positions: [unit('Clerk', { 'customers.canView': false })],
    });
    const { setup } = await served(t.rootCall);
    const inDept = await added(t.rootCall, {
      code: 'DEPT',
      departmentId: setup.departments[0]?.id,
    });
    const inPos = await added(t.rootCall, { code: 'POS', positionId: setup.positions[0]?.id });
    const without = await (async () => {
      const reply = await added(t.rootCall, { code: 'NONE' });
      return reply;
    })();
    const d = await permissionsOf(t, 'DEPT', inDept.password as string);
    expect(d['orders.canView']).toBe(false);
    expect(d['customers.canView']).toBe(true);
    const p = await permissionsOf(t, 'POS', inPos.password as string);
    expect(p['customers.canView']).toBe(false);
    expect(p['orders.canView']).toBe(true);
    expect(await permissionsOf(t, 'NONE', without.password as string)).toEqual(STARTING);
    // the person's own refusal comes last
    const doc = await personCalls.doc(t.rootCall, without.employee.employee.id);
    const own = await t.rootCall.send('PUT', `/api/employees/${without.employee.employee.id}`, {
      version: doc.version,
      name: 'N',
      extra: {},
      permissions: { 'products.canView': false },
    });
    expect(own.statusCode).toBe(200);
    expect((await permissionsOf(t, 'NONE', without.password as string))['products.canView']).toBe(
      false,
    );
  });
});

describe('A save that does not speak of the layer keeps it, and no save gives one to a company that holds none', () => {
  it('keeps the stored layer through a save that does not speak of it', async () => {
    const t = await newCompany();
    await t.setup({ departments: [unit('Kho')] });
    expect((await served(t.rootCall)).setup.base).toEqual(STARTING);
    expect((await storedRaw(t)).base).toEqual(STARTING);
  });

  it('gives a company without one none, however it is sent', async () => {
    const t = await staffTenant(cs);
    const before = await served(t.rootCall);
    const reply = await save(t.rootCall, before.version, {
      departments: [],
      positions: [],
      base: ALL,
      extra: {},
    });
    expect(reply.statusCode).toBe(200);
    expect(reply.json<{ setup: StaffSetup }>().setup.base).toBeUndefined();
    expect((await storedRaw(t)).base).toBeUndefined();
  });

  it('is a 409 for a save over a stale version, and the staff copy’s version moves with the layer', async () => {
    const t = await newCompany();
    const stale = (await served(t.rootCall)).version;
    const copyVersion = async () =>
      (await t.rootCall.get('/api/copies/staff')).json<{ version: string }>().version;
    const held = await copyVersion();
    const record = await partOf(t.client, t.id, 'staff-setup');
    const data = record?.record as { extra: object };
    await putPart(t.client, t.id, 'staff-setup', {
      ...data,
      base: { ...ALL, 'orders.canView': false },
    });
    expect(await copyVersion()).not.toBe(held);
    const reply = await save(t.rootCall, stale, { departments: [], positions: [], extra: {} });
    expect(reply.statusCode).toBe(409);
    expect(
      reply.json<{ current: { setup: StaffSetup } }>().current.setup.base?.['orders.canView'],
    ).toBe(false);
  });
});
