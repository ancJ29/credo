import {
  addEmployeeReplySchema,
  employeeRoutes,
  EVERYONE_NAME,
  IMPORT_ROUTE,
  PERMISSIONS,
  recordKeys,
  signInRoutes,
  storedStaffSetupSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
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
const unit = (name: string) => ({ name, permissions: {}, extra: {} });
const add = (call: Call, over: object = {}) =>
  call.send('POST', '/api/employees', { name: 'Tuấn', extra: {}, ...over });
const added = async (call: Call, over: object = {}) => {
  const reply = await add(call, over);
  expect(reply.statusCode).toBe(201);
  return addEmployeeReplySchema.parse(reply.json());
};

/** A company whose one department is `Everyone` with every right, no position. */
async function groupTenant() {
  const t = await staffTenant(cs);
  const set = await t.setup({
    departments: [{ name: EVERYONE_NAME, permissions: ALL, extra: {} }],
  });
  const group = set.setup.departments[0] as { id: string; name: string };
  return { t, group };
}

describe('A person added by hand with no department named starts in the company’s only department', () => {
  it('puts a person the owner adds in the group, and signs them in', async () => {
    const { t, group } = await groupTenant();
    const reply = await added(t.rootCall);
    expect(reply.employee.employee.department).toEqual({ id: group.id, name: EVERYONE_NAME });
    expect(reply.employee.employee.position).toBeNull();
    expect(reply.password).not.toBeNull();
  });

  it('does the same for a colleague who may add people, who still gives no sign-in', async () => {
    const { t, group } = await groupTenant();
    const clerk = await t.staff(
      'CLERK',
      { own: { 'staff.canCreate': true } },
      { position: null, department: null },
    );
    await t.setup({ departments: [group], positions: [] });
    const reply = await added(clerk.call);
    expect(reply.employee.employee.department).toEqual({ id: group.id, name: EVERYONE_NAME });
    expect(reply.password).toBeNull();
  });

  it('keeps null as none, and an explicit department as named', async () => {
    const { t, group } = await groupTenant();
    expect(
      (await added(t.rootCall, { departmentId: null })).employee.employee.department,
    ).toBeNull();
    const named = await added(t.rootCall, { departmentId: group.id });
    expect(named.employee.employee.department?.id).toBe(group.id);
  });

  it('gives none where there are two departments, or a position', async () => {
    const { t, group } = await groupTenant();
    await t.setup({ departments: [group, unit('Sales')] });
    expect((await added(t.rootCall)).employee.employee.department).toBeNull();
    await t.setup({ departments: [group], positions: [unit('Clerk')] });
    expect((await added(t.rootCall, { name: 'Bình' })).employee.employee.department).toBeNull();
  });

  it('refuses a colleague who names a department, 403', async () => {
    const { t, group } = await groupTenant();
    const clerk = await t.staff(
      'CLERK',
      { own: { 'staff.canCreate': true } },
      { position: null, department: null },
    );
    await t.setup({ departments: [group], positions: [] });
    expect((await add(clerk.call, { departmentId: group.id })).statusCode).toBe(403);
  });

  it('does not use the rule in the import', async () => {
    const { t } = await groupTenant();
    const sent = await t.rootCall.send('POST', IMPORT_ROUTE, {
      rows: [{ name: 'Lan', extra: {} }],
    });
    expect(sent.statusCode).toBe(200);
    const list = (await t.rootCall.get('/api/employees')).json<{
      employees: { department: unknown }[];
    }>();
    expect(list.employees.map((p) => p.department)).toEqual([null]);
  });

  it('leaves a person of the group without the owner’s acts', async () => {
    const { t } = await groupTenant();
    const reply = await added(t.rootCall, { code: 'TUAN' });
    const session = await signIn(t.app, { name: 'TUAN', password: reply.password as string });
    const member = t.as(session.body.authId);
    const id = reply.employee.employee.id;
    expect((await member.send('PUT', employeeRoutes.password(id), {})).statusCode).toBe(403);
    expect((await member.send('POST', employeeRoutes.delete(id), {})).statusCode).toBe(403);
    expect((await member.send('POST', IMPORT_ROUTE, { rows: [] })).statusCode).toBe(403);
    expect((await member.send('POST', signInRoutes.issueQr(id), {})).statusCode).toBe(403);
  });
});

describe('The group is stored with every right ticked', () => {
  it('is readable as stored', async () => {
    const { t, group } = await groupTenant();
    const stored = await t.client.getRecord(recordKeys.tenant(t.id).staffSetup);
    const setup = storedStaffSetupSchema.parse(stored?.data);
    expect(setup.departments[0]?.id).toBe(group.id);
    expect(setup.departments[0]?.permissions).toEqual(ALL);
  });
});
