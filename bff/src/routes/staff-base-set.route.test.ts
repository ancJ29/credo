import {
  baseSetup,
  clientStaffSetupReplySchema,
  clientStaffSetupRoute,
  PERMISSIONS,
  type PermissionLayer,
  resolvePermissions,
  signInRoutes,
  storedStaffSetup,
  type StaffSetup,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { joinedOperator } from '../../tests/operator';
import { personCalls, staffTenant } from '../../tests/staff';
import { signIn, withAuth } from '../../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Tenant = Awaited<ReturnType<typeof staffTenant>>;

const ALL = Object.fromEntries(PERMISSIONS.map((id) => [id, true]));
const unit = (name: string, permissions: PermissionLayer = {}) => ({
  name,
  permissions,
  extra: {},
});
const without = (id: (typeof PERMISSIONS)[number]) => ({ ...ALL, [id]: false });

/** A company made as the operator makes one: the layer stored, every right ticked, no department. */
async function newCompany() {
  const t = await staffTenant(cs);
  const setup = storedStaffSetup(baseSetup());
  expect(await t.client.putRecord(t.keys.staffSetup, setup, null)).not.toBe('moved');
  return t;
}
const stored = async (t: Tenant) =>
  (await t.client.getRecord(t.keys.staffSetup))?.data as {
    departments: { permissions: PermissionLayer }[];
    extra: Record<string, unknown>;
  };
const served = async (t: Tenant) =>
  (await t.rootCall.get('/api/staff-setup')).json<{ setup: StaffSetup; version: string }>();
/** The root's save: what a page sends, the setup it read with `next` over it. */
const saveAs = async (t: Tenant, next: object, call = t.rootCall) => {
  const was = await served(t);
  return call.send('PUT', '/api/staff-setup', {
    version: was.version,
    setup: {
      departments: was.setup.departments,
      positions: was.setup.positions,
      extra: {},
      ...next,
    },
  });
};
const rightsOf = async (t: Tenant, authId: string) =>
  resolvePermissions([
    (await t.as(authId).get('/api/auth/me')).json<{ user: { permissions: PermissionLayer } }>().user
      .permissions,
  ]);

describe('Only who may save the setup today may change the layer', () => {
  it('lets the owner change it, and stores the rights ticked under the layer’s key', async () => {
    const t = await newCompany();
    const reply = await saveAs(t, { base: without('orders.canView') });
    expect(reply.statusCode).toBe(200);
    expect((await stored(t)).extra).toEqual({ base: without('orders.canView') });
    expect((await served(t)).setup.base).toEqual(without('orders.canView'));
  });

  it('refuses a colleague who holds every right, 403, and the layer stays', async () => {
    const t = await newCompany();
    const colleague = await t.staff('ALLRIGHTS', { own: ALL });
    expect(await rightsOf(t, colleague.authId)).toEqual(
      expect.objectContaining({ 'staff.canEdit': true, 'settings.canEdit': true }),
    );
    const reply = await saveAs(t, { base: without('orders.canView') }, colleague.call);
    expect(reply.statusCode).toBe(403);
    expect((await stored(t)).extra).toEqual({ base: ALL });
  });

  it('lets credo’s operator change a client’s layer on its page, and nobody signed out', async () => {
    const t = await newCompany();
    const op = await joinedOperator({ ...t, app: t.app.app });
    const was = (await t.rootCall.get('/api/staff-setup')).json<{
      setup: StaffSetup;
      version: string;
    }>();
    const body = {
      version: was.version,
      setup: { departments: [], positions: [], extra: {}, base: without('products.canView') },
    };
    const put = (headers: Record<string, string>) =>
      t.app.app.inject({
        method: 'PUT',
        url: clientStaffSetupRoute(t.code),
        headers,
        payload: body,
      });
    expect((await put({})).statusCode).toBe(401);
    expect((await stored(t)).extra).toEqual({ base: ALL });
    const done = await put(withAuth(op.authId));
    expect(done.statusCode).toBe(200);
    expect(clientStaffSetupReplySchema.parse(done.json()).setup.base).toEqual(
      without('products.canView'),
    );
    expect((await stored(t)).extra).toEqual({ base: without('products.canView') });
  });
});

describe('A right taken away for everybody is gone at the next call, and a department gives it back', () => {
  it('takes it from a person in no department, who keeps every other right, and gives it back when put back', async () => {
    const t = await newCompany();
    const tuan = await personCalls.added(t.rootCall, { code: 'TUAN', name: 'Tuấn' });
    const session = await signIn(t.app, { name: 'TUAN', password: tuan.password as string });
    const authId = session.body.authId;
    expect((await rightsOf(t, authId))['orders.canView']).toBe(true);

    expect((await saveAs(t, { base: without('orders.canView') })).statusCode).toBe(200);
    const after = await rightsOf(t, authId);
    expect(after['orders.canView']).toBe(false);
    expect(after['customers.canView']).toBe(true);
    // the owner's own acts are still not his
    expect(
      (await t.as(authId).send('POST', signInRoutes.issueQr(tuan.employee.employee.id), {}))
        .statusCode,
    ).toBe(403);

    expect((await saveAs(t, { base: ALL })).statusCode).toBe(200);
    expect((await rightsOf(t, authId))['orders.canView']).toBe(true);
  });

  it('is given back to the people of a department that ticks it, and taken from those of one that refuses it', async () => {
    const t = await newCompany();
    await saveAs(t, {
      base: without('orders.canView'),
      departments: [
        unit('Sales', { 'orders.canView': true }),
        unit('Kho', { 'customers.canView': false }),
      ],
    });
    const { setup } = await served(t);
    const [sales, kho] = setup.departments;
    const inSales = await personCalls.added(t.rootCall, { code: 'S1', departmentId: sales?.id });
    const inKho = await personCalls.added(t.rootCall, { code: 'K1', departmentId: kho?.id });
    const bare = await personCalls.added(t.rootCall, { code: 'B1' });
    const of = async (code: string, password: string | null | undefined) =>
      rightsOf(t, (await signIn(t.app, { name: code, password: password as string })).body.authId);
    expect((await of('S1', inSales.password))['orders.canView']).toBe(true);
    const k = await of('K1', inKho.password);
    expect(k['orders.canView']).toBe(false);
    expect(k['customers.canView']).toBe(false);
    const b = await of('B1', bare.password);
    expect(b['orders.canView']).toBe(false);
    expect(b['customers.canView']).toBe(true);
  });

  it('stores a department’s refusal as a refusal, and a department that does not name a right as no value', async () => {
    const t = await newCompany();
    await saveAs(t, { departments: [unit('Kho', { 'customers.canView': false })] });
    expect((await stored(t)).departments[0]?.permissions).toEqual({ 'customers.canView': false });
    const kho = (await served(t)).setup.departments;
    await saveAs(t, { departments: [{ ...kho[0], permissions: {} }] });
    expect((await stored(t)).departments[0]?.permissions).toEqual({});
  });
});

describe('A company that exists sends and stores what it did', () => {
  it('ignores a layer sent to a company that holds none, and stores the same bytes as a save without it', async () => {
    const t = await staffTenant(cs);
    const depts = [unit('Kho', { 'orders.canView': true })];
    expect((await saveAs(t, { departments: depts })).statusCode).toBe(200);
    const plain = await stored(t);
    expect((await saveAs(t, { base: ALL })).statusCode).toBe(200);
    expect(await stored(t)).toEqual(plain);
    expect(plain.extra).toEqual({});
    expect((await served(t)).setup.base).toBeUndefined();
  });

  it('keeps a layer through a save that does not name one, and still refuses a base that is no layer, 400', async () => {
    const t = await newCompany();
    await saveAs(t, { base: without('orders.canView') });
    await saveAs(t, { departments: [unit('Kho')] });
    expect((await stored(t)).extra).toEqual({ base: without('orders.canView') });
    expect((await saveAs(t, { base: { 'orders.canView': 'yes' } })).statusCode).toBe(400);
    expect((await saveAs(t, { base: { nothing: true } })).statusCode).toBe(400);
    expect((await stored(t)).extra).toEqual({ base: without('orders.canView') });
  });
});
