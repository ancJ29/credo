import {
  addEmployeeReplySchema,
  baseSetup,
  employeeRoutes,
  IMPORT_ROUTE,
  PERMISSIONS,
  type PermissionLayer,
  resolvePermissions,
  signInRoutes,
  storedStaffSetup,
  storedStaffSetupSchema,
  type StaffSetup,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { z } from 'zod';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { staffTenant } from '../../tests/staff';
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

/** The record's shape as `main`'s release reads it, held here as a literal so that it stays what
 * `main` has: strict, `extra` a free bag, no field for the company's layer. */
const mainsStoredSetup = z.strictObject({
  departments: z.array(z.unknown()),
  positions: z.array(z.unknown()),
  fields: z.unknown().optional(),
  customFields: z.unknown().optional(),
  numbering: z.unknown().optional(),
  extra: z.record(z.string(), z.unknown()),
  catalogue: z.literal(2).optional(),
});

/** A company made as the operator makes one: the layer stored, every right ticked, no department. */
async function newCompany() {
  const t = await staffTenant(cs);
  const setup = storedStaffSetup(baseSetup());
  expect(await t.client.putRecord(t.keys.staffSetup, setup, null)).not.toBe('moved');
  return t;
}
const storedRaw = async (t: Tenant) =>
  (await t.client.getRecord(t.keys.staffSetup))?.data as { extra: Record<string, unknown> };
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
    expect((await storedRaw(t))?.extra ?? {}).not.toHaveProperty('base');
  });
});

describe('A new company has the layer, and a person in no department holds every right but the owner’s acts', () => {
  it('is stored under extra.base, whole, and served as setup.base with nothing in extra', async () => {
    const t = await newCompany();
    expect((await storedRaw(t)).extra).toEqual({ base: ALL });
    const read = await served(t.rootCall);
    expect(read.setup.base).toEqual(ALL);
    expect(read.setup.extra).toEqual({});
    expect(read.setup.departments).toEqual([]);
    expect(read.setup.positions).toEqual([]);
  });

  it('gives a person added by name alone every right, a place in the drivers’ list, and none of the owner’s acts', async () => {
    const t = await newCompany();
    const reply = await added(t.rootCall, { code: 'TUAN' });
    expect(reply.employee.employee.department).toBeNull();
    const session = await signIn(t.app, { name: 'TUAN', password: reply.password as string });
    expect(await meOf(t, session.body.authId)).toEqual(ALL);
    const member = t.as(session.body.authId);
    const drivers = (await member.get('/api/drivers')).json<{ drivers: { code: string }[] }>();
    expect(drivers.drivers.map((d) => d.code)).toContain('TUAN');
    const id = reply.employee.employee.id;
    const doc = (await member.get(`/api/employees/${id}`)).json<{ version: string }>();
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
    expect(await permissionsOf(t, 'NONE', without.password as string)).toEqual(ALL);
    // the person's own refusal comes last
    const doc = (await t.rootCall.get(`/api/employees/${without.employee.employee.id}`)).json<{
      version: string;
    }>();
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

describe('The layer is the BFF’s: a request cannot set it, a save keeps it, no reply shows it in extra', () => {
  it('drops extra.base sent with a save, and keeps the stored layer', async () => {
    const t = await newCompany();
    const before = await served(t.rootCall);
    const reply = await save(t.rootCall, before.version, {
      departments: [],
      positions: [],
      extra: { base: NONE, note: 'kept' },
    });
    expect(reply.statusCode).toBe(200);
    const body = reply.json<{ setup: StaffSetup }>();
    expect(body.setup.base).toEqual(ALL);
    expect(body.setup.extra).toEqual({ note: 'kept' });
    expect(reply.body).not.toContain('"base":{"customers.canView":false');
    expect((await storedRaw(t)).extra).toEqual({ base: ALL, note: 'kept' });
    expect((await served(t.rootCall)).setup.extra).toEqual({ note: 'kept' });
  });

  it('keeps the stored layer through a save that does not speak of it', async () => {
    const t = await newCompany();
    await t.setup({ departments: [unit('Kho')] });
    expect((await served(t.rootCall)).setup.base).toEqual(ALL);
    expect((await storedRaw(t)).extra).toEqual({ base: ALL });
  });

  it('gives a company without one none through extra.base, however it is sent', async () => {
    const t = await staffTenant(cs);
    const before = await served(t.rootCall);
    const reply = await save(t.rootCall, before.version, {
      departments: [],
      positions: [],
      extra: { base: ALL },
    });
    expect(reply.statusCode).toBe(200);
    expect(reply.json<{ setup: StaffSetup }>().setup.base).toBeUndefined();
    expect((await storedRaw(t)).extra).toEqual({});
  });

  it('refuses a save whose extra and the layer together pass the bag’s bound, 400', async () => {
    const t = await newCompany();
    const before = await served(t.rootCall);
    const filler = { text: 'x'.repeat(8 * 1024 - 40) };
    const reply = await save(t.rootCall, before.version, {
      departments: [],
      positions: [],
      extra: filler,
    });
    expect(reply.statusCode).toBe(400);
  });

  it('is a 409 for a save over a stale version, and the staff copy’s version moves with the layer', async () => {
    const t = await newCompany();
    const stale = (await served(t.rootCall)).version;
    const copyVersion = async () =>
      (await t.rootCall.get('/api/copies/staff')).json<{ version: string }>().version;
    const held = await copyVersion();
    const record = await t.client.getRecord(t.keys.staffSetup);
    const data = record?.data as { extra: object };
    await t.client.putRecord(
      t.keys.staffSetup,
      { ...data, extra: { base: { ...ALL, 'orders.canView': false } } },
      record?.tag ?? null,
    );
    expect(await copyVersion()).not.toBe(held);
    const reply = await save(t.rootCall, stale, { departments: [], positions: [], extra: {} });
    expect(reply.statusCode).toBe(409);
    expect(
      reply.json<{ current: { setup: StaffSetup } }>().current.setup.base?.['orders.canView'],
    ).toBe(false);
  });

  it('parses under the shape main’s release reads: strict, extra a free bag', async () => {
    const t = await newCompany();
    await t.setup({ departments: [unit('Kho')], extra: { note: 1 } });
    const raw = await storedRaw(t);
    expect(mainsStoredSetup.safeParse(raw).success).toBe(true);
    expect(raw).not.toHaveProperty('base');
    expect(raw.extra).toEqual({ note: 1, base: ALL });
    // and what main reads, this release reads back whole
    expect(storedStaffSetupSchema.parse(raw).base).toEqual(ALL);
  });
});

describe('A layer stored malformed is no way in', () => {
  it('reads as a layer that gives nothing: nobody gains, the other layers still hold, the setup is served', async () => {
    const t = await staffTenant(cs);
    const dept = { 'orders.canView': true };
    const mixed = await t.staff('MIXED', { department: dept });
    const bare = await t.staff('BARE', {}, { department: null, position: null });
    for (const malformed of [{ 'orders.canView': 'yes' }, { nonsense: true }, 'all', [true], 7]) {
      const record = await t.client.getRecord(t.keys.staffSetup);
      const data = record?.data as { extra: object };
      await t.client.putRecord(
        t.keys.staffSetup,
        { ...data, extra: { base: malformed } },
        record?.tag ?? null,
      );
      const read = await served(t.rootCall);
      expect(read.setup.base).toEqual({});
      expect(read.setup.extra).toEqual({});
      const me = (who: { authId: string }) => meOf(t, who.authId);
      expect(await me(bare)).toEqual(NONE);
      expect((await me(mixed))['orders.canView']).toBe(true);
    }
  });
});
