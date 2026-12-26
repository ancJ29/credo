import {
  DEVICE_HEADER,
  type ActivityClient,
  ActivityError,
  employeeRoutes,
  customerRoutes,
  HISTORY_PAGE,
  OWN_ACTS,
  ownActsReplySchema,
  ownHistoryReplySchema,
  ROUTES,
  personActorId,
  personHistoryReplySchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { clientOf, type RunningAudit, startAudit } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { putInList } from '../../tests/lists';
import { personCalls, staffTenant } from '../../tests/staff';
import { DEVICE, withAuth } from '../../tests/tenant';

let cs: RunningCStorage;
let audit: RunningAudit;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
  audit = await startAudit(inject('auditBinary'));
});
afterAll(async () => {
  await cs.stop();
  await audit.stop();
});

type Tenant = Awaited<ReturnType<typeof staffTenant>>;
type Call = Tenant['rootCall'];

const NOW = Date.UTC(2026, 10, 28, 9, 0, 0);
const SIZE = { key: 'size', label: { vi: 'Cỡ áo', en: 'Shirt size' }, kind: 'text' };

/** A tenant whose BFF logs to the real audit service, and a person the root added. */
async function setup(activity: ActivityClient | null = clientOf(audit)) {
  const t = await staffTenant(cs, {
    now: () => NOW,
    ...(activity === null ? {} : { activity }),
  });
  const { employee } = await personCalls.added(t.rootCall, { name: 'Mai Linh', code: 'EMP-1' });
  return { t, person: employee.employee, version: employee.version };
}

const history = (call: Call, id: string, query = '') =>
  call.get(`${employeeRoutes.history(id)}${query}`);

const historyBy = (call: Call, id: string, query = '') =>
  call.get(`${employeeRoutes.historyBy(id)}${query}`);

/** The lines of a page the call must have answered whole. */
async function lines(call: Call, id: string, query = '') {
  const reply = await history(call, id, query);
  expect(reply.statusCode).toBe(200);
  return personHistoryReplySchema.parse(reply.json());
}

/** A save of the person as the root, over the version given; answers the new version. */
async function save(t: Tenant, id: string, version: string, over: object) {
  const reply = await t.rootCall.send('PUT', employeeRoutes.one(id), {
    version,
    name: 'Mai Linh',
    extra: {},
    ...over,
  });
  expect(reply.statusCode).toBe(200);
  return reply.json<{ version: string }>().version;
}

describe('A person’s history is what was done to them, newest first, each act with who and when', () => {
  it('reads an add, a save, a password and a save that changed the code as lines, naming the fields a save changed and never a value', async () => {
    const { t, person, version } = await setup();
    const saved = await save(t, person.id, version, {
      name: 'Mai Linh Tran',
      extra: { phone: '0901234567', note: 'late shift' },
    });
    const password = 'Mai-secret-pass-77!';
    expect(
      (await t.rootCall.send('PUT', employeeRoutes.password(person.id), { password })).statusCode,
    ).toBe(200);
    expect(
      (
        await t.rootCall.send('PUT', employeeRoutes.one(person.id), {
          version: saved,
          name: 'Mai Linh Tran',
          extra: { phone: '0901234567', note: 'late shift' },
          code: 'EMP-9',
        })
      ).statusCode,
    ).toBe(200);

    const page = await lines(t.rootCall, person.id);

    expect(page.next).toBeNull();
    expect(page.lines.map((line) => line.action)).toEqual([
      'employee.save',
      'employee.password',
      'employee.save',
      'employee.create',
    ]);
    expect(page.lines.every((line) => line.by === 'root')).toBe(true);
    expect(page.lines[0]?.changed).toEqual(['code']);
    expect(page.lines[2]?.changed).toEqual(['name', 'phone', 'note']);
    expect(page.lines.every((line) => line.at === new Date(NOW).toISOString())).toBe(true);
    const text = JSON.stringify(page);
    for (const value of ['Mai Linh Tran', '0901234567', 'late shift', password, 'EMP-9']) {
      expect(text).not.toContain(value);
    }
  });

  it('names a person’s save by who made it, as shown then', async () => {
    const { t, person } = await setup();
    const clerk = await t.staff('CLERK', { own: { 'staff.canView': true, 'staff.canEdit': true } });
    const doc = await personCalls.doc(t.rootCall, person.id);
    const reply = await clerk.call.send('PUT', employeeRoutes.one(person.id), {
      version: doc.version,
      name: 'Mai L',
      extra: {},
    });
    expect(reply.statusCode).toBe(200);

    const page = await lines(t.rootCall, person.id);

    expect(page.lines[0]).toMatchObject({
      action: 'employee.save',
      by: clerk.employee.name,
      byId: clerk.employee.id,
      changed: ['name'],
    });
    // the add was the owner's, who holds no person: a name and no id
    expect(page.lines.at(-1)).toMatchObject({ action: 'employee.create' });
    expect(page.lines.at(-1)).not.toHaveProperty('byId');
  });

  it('drops a refused attempt, though the log holds it', async () => {
    const { t, person, version } = await setup();
    await save(t, person.id, version, { name: 'Mai L' });
    const stale = await t.rootCall.send('PUT', employeeRoutes.one(person.id), {
      version,
      name: 'Other',
      extra: {},
    });
    expect(stale.statusCode).toBe(409);

    const held = await clientOf(audit).readTarget(t.id, person.id);
    expect(held.entries.map((entry) => (entry.memo as { outcome: string }).outcome)).toEqual([
      'refused',
      'saved',
      'saved',
    ]);
    expect((await lines(t.rootCall, person.id)).lines.map((line) => line.action)).toEqual([
      'employee.save',
      'employee.create',
    ]);
  });

  it('names what the person’s page shows now: an own field once the setup holds it, never a field switched off or a key the page does not know', async () => {
    const { t, person, version } = await setup();
    await t.switches({ personalPhone: true });
    await save(t, person.id, version, {
      extra: { size: 'L', personalPhone: '0900', secret: 'hidden' },
    });
    await t.switches({ personalPhone: false });
    expect((await lines(t.rootCall, person.id)).lines[0]?.changed).toBeUndefined();

    await t.setup({ customFields: [SIZE] });
    await t.switches({ personalPhone: true });
    expect((await lines(t.rootCall, person.id)).lines[0]?.changed).toEqual([
      'personalPhone',
      { own: 'size', label: SIZE.label },
    ]);
  });

  it('names the short name by its switch, and a personal item only to who holds the right, never a value', async () => {
    const { t, person, version } = await setup();
    await t.switches({ shortName: true, idCard: true });
    await save(t, person.id, version, {
      shortName: 'Linh',
      personal: { idCard: '000123456789' },
    });
    const viewer = await t.staff('VIEWER', { own: { 'staff.canView': true } });
    const sees = await t.staff('SEES', {
      own: { 'staff.canView': true, 'staff.canSeePersonal': true },
    });
    const changed = async (call: Call) => (await lines(call, person.id)).lines[0]?.changed;

    expect(await changed(t.rootCall)).toEqual(['shortName', 'idCard']);
    expect(await changed(sees.call)).toEqual(['shortName', 'idCard']);
    expect(await changed(viewer.call)).toEqual(['shortName']);
    expect(JSON.stringify((await lines(viewer.call, person.id)).lines)).not.toMatch(/0001234|Linh/);

    await t.switches({ shortName: false, idCard: false });
    expect(await changed(t.rootCall)).toBeUndefined();
  });

  it('names the permissions to the root alone', async () => {
    const { t, person, version } = await setup();
    await save(t, person.id, version, { permissions: { 'orders.canView': true } });
    const viewer = await t.staff('VIEWER', { own: { 'staff.canView': true } });

    expect((await lines(t.rootCall, person.id)).lines[0]?.changed).toEqual(['permissions']);
    expect((await lines(viewer.call, person.id)).lines[0]?.changed).toBeUndefined();
  });

  it('names no act on an item the company switched off, and the QR and passkey acts to the root alone', async () => {
    const { t, person } = await setup();
    const viewer = await t.staff('VIEWER', { own: { 'staff.canView': true } });
    await clientOf(audit).log(
      ['employee.photo', 'employee.email', 'employee.qr', 'employee.passkey'].map((action, n) => ({
        clientId: t.id,
        actorId: 'root',
        action: action as 'employee.qr',
        targetId: person.id,
        memo: { by: 'root', before: null, after: null, outcome: 'saved' },
        timestamp: new Date(NOW + n + 1).toISOString(),
      })),
    );
    const actions = async (call: Call) =>
      (await lines(call, person.id)).lines.map((line) => line.action);

    // the photo is off until the company turns it on; the email, QR and passkey are on
    expect(await actions(t.rootCall)).toEqual([
      'employee.passkey',
      'employee.qr',
      'employee.email',
      'employee.create',
    ]);
    expect(await actions(viewer.call)).toEqual(['employee.email', 'employee.create']);

    await t.methods({ email: false, qr: false, passkey: false });
    await t.switches({ avatar: true });
    expect(await actions(t.rootCall)).toEqual(['employee.photo', 'employee.create']);
  });

  it('has the person’s own password change, from now on, by their own name', async () => {
    const { t } = await setup();
    const own = await t.staff('OWN', { own: { 'staff.canView': true } });
    const changed = await t.app.inject({
      method: 'PUT',
      url: '/api/auth/password',
      headers: { ...withAuth(own.authId), [DEVICE_HEADER]: DEVICE },
      payload: { current: own.password, password: 'Own-new-pass-77!' },
    });
    expect(changed.statusCode).toBe(200);

    const page = await lines(t.rootCall, own.employee.id);

    expect(page.lines).toEqual([
      expect.objectContaining({ action: 'employee.password', by: own.employee.name }),
    ]);
  });

  it('reads the log of this client alone', async () => {
    const { t, person } = await setup();
    const other = await staffTenant(cs, { code: 'other-co', activity: clientOf(audit) });
    const there = await personCalls.added(other.rootCall, { name: 'Else', code: 'EMP-1' });

    expect((await lines(t.rootCall, person.id)).lines).toHaveLength(1);
    expect((await history(t.rootCall, there.employee.employee.id)).statusCode).toBe(404);
    expect((await lines(other.rootCall, there.employee.employee.id)).lines).toHaveLength(1);
  });
});

describe('A person’s history comes in pages of twenty, each asked for by the cursor the last one gave', () => {
  it('answers twenty lines and a cursor, then the rest and none', async () => {
    const { t, person } = await setup();
    await clientOf(audit).log(
      Array.from({ length: 24 }, (_, index) => ({
        clientId: t.id,
        actorId: 'root',
        action: 'employee.code' as const,
        targetId: person.id,
        memo: { by: `Lan ${index}`, before: null, after: null, outcome: 'saved' },
        timestamp: new Date(NOW + index).toISOString(),
      })),
    );

    const first = await lines(t.rootCall, person.id);
    expect(first.lines).toHaveLength(HISTORY_PAGE);
    expect(first.next).not.toBeNull();
    const second = await lines(t.rootCall, person.id, `?after=${first.next}`);
    expect(second.lines).toHaveLength(5);
    expect(second.next).toBeNull();
    const ids = [...first.lines, ...second.lines].map((line) => line.id);
    expect(new Set(ids).size).toBe(25);
  });

  it('reads past a page of day closings, which are acts on a driver but no line of the person, so a page holds lines or is the last', async () => {
    const { t, person } = await setup();
    await clientOf(audit).log([
      ...Array.from({ length: 21 }, (_, index) => ({
        clientId: t.id,
        actorId: 'root',
        action: 'reconciliation.close' as const,
        targetId: person.id,
        memo: { by: 'Lan', before: null, after: null, outcome: 'saved' },
        timestamp: new Date(NOW + 10_000 + index).toISOString(),
      })),
    ]);

    const first = await lines(t.rootCall, person.id);
    expect(first.lines.length).toBeGreaterThan(0);
    expect(first.lines.map((line) => line.action)).not.toContain('reconciliation.close');
    expect(first.next).toBeNull();
  });

  it('says how far back it read when a run of entries giving no line is longer than it reads past, so a client bounds the list by it', async () => {
    const { t, person } = await setup();
    await clientOf(audit).log(
      Array.from({ length: 130 }, (_, index) => ({
        clientId: t.id,
        actorId: 'root',
        action: 'reconciliation.close' as const,
        targetId: person.id,
        memo: { by: 'Lan', before: null, after: null, outcome: 'saved' },
        timestamp: new Date(NOW + 10_000 + index).toISOString(),
      })),
    );

    const first = await lines(t.rootCall, person.id);

    // five pages of twenty were read, newest first: the oldest of them is the 31st closing
    expect(first.lines).toEqual([]);
    expect(first.next).not.toBeNull();
    expect(first.reached).toBe(new Date(NOW + 10_000 + 30).toISOString());
    const rest = await lines(t.rootCall, person.id, `?after=${first.next}`);
    expect(Date.parse(rest.reached!)).toBeLessThan(Date.parse(first.reached!));
    expect(rest.lines.length).toBeGreaterThan(0);
  });

  it('refuses a cursor that is no text, one the log refuses, and a query it does not know, as a 400', async () => {
    const { t, person } = await setup();
    for (const query of ['?after=!!', '?after=', '?after=abc', '?page=2']) {
      expect((await history(t.rootCall, person.id, query)).statusCode, query).toBe(400);
    }
  });
});

describe('Who may read a person’s history, and when it cannot be read', () => {
  it('is answered to whoever may see the staff, and refused to the rest and to no one signed in', async () => {
    const { t, person } = await setup();
    const viewer = await t.staff('VIEWER', { own: { 'staff.canView': true } });
    const none = await t.staff('NONE');

    expect((await history(viewer.call, person.id)).statusCode).toBe(200);
    expect((await history(none.call, person.id)).statusCode).toBe(403);
    expect((await history(t.as(''), person.id)).statusCode).toBe(401);
  });

  it('is a 404 for an id no person holds, or no id', async () => {
    const { t } = await setup();
    for (const id of [newId(), 'nobody']) {
      expect((await history(t.rootCall, id)).statusCode, id).toBe(404);
    }
  });

  it('is a 503 with no log configured, one that does not answer, or one that refuses', async () => {
    const real = clientOf(audit);
    const failing = (error: Error): ActivityClient => ({
      ...real,
      readTarget: () => Promise.reject(error),
      readActor: () => Promise.reject(error),
    });
    for (const activity of [
      null,
      failing(new ActivityError(null, 'did not answer')),
      failing(new ActivityError(500, 'broke')),
      failing(new Error('odd')),
    ]) {
      const { t, person } = await setup(activity);
      for (const read of [history, historyBy]) {
        const reply = await read(t.rootCall, person.id);
        expect(reply.statusCode).toBe(503);
        expect(reply.body).not.toContain(audit.key);
      }
    }
  });
});

describe('A person’s own acts are what they did, newest first, each with what it was done to', () => {
  /** A clerk who may see and add people and edit customers, and a customer to save. */
  async function clerkSetup() {
    const { t, person } = await setup();
    const clerk = await t.staff('CLERK', {
      own: {
        'staff.canView': true,
        'staff.canCreate': true,
        'staff.canEdit': true,
        'customers.canView': true,
        'customers.canEdit': true,
      },
    });
    const customer = { id: newId(), code: 'KH-1', name: 'Acme', extra: {} };
    const { v } = await putInList(t.client, t.id, 'customers', customer);
    const saved = await clerk.call.send('PUT', customerRoutes.one(customer.id), {
      name: 'Acme 2',
      extra: {},
      version: v,
    });
    expect(saved.statusCode).toBe(200);
    const added = await personCalls.added(clerk.call, { name: 'Else', code: 'EMP-7' });
    return { t, person, clerk, added: added.employee.employee };
  }

  const own = async (call: Call, id: string, query = '') => {
    const reply = await historyBy(call, id, query);
    expect(reply.statusCode).toBe(200);
    return ownHistoryReplySchema.parse(reply.json());
  };

  it('reads a person’s save of a customer and add of a person, newest first, and no value or name', async () => {
    const { t, clerk, added } = await clerkSetup();

    const page = await own(t.rootCall, clerk.employee.id);

    expect(page.next).toBeNull();
    expect(page.lines.map((line) => line.action)).toEqual(['employee.create', 'customer.save']);
    expect(page.lines[0]?.target).toBe(added.id);
    expect(page.lines[1]).not.toHaveProperty('target');
    const text = JSON.stringify(page);
    for (const value of ['Acme', 'Else', 'EMP-7']) expect(text).not.toContain(value);
  });

  it('names the record an act was on by its code, to whoever may see that kind of record and to no one else, never a name or a value', async () => {
    const { t, clerk } = await clerkSetup();
    const reader = await t.staff('READER', { own: { 'staff.canView': true } });

    const seen = await own(t.rootCall, clerk.employee.id);
    const unseen = await own(reader.call, clerk.employee.id);
    // seeing another kind of record is no sight of a customer's page; seeing customers is
    const other = await t.staff('OTHER', {
      own: { 'staff.canView': true, 'products.canView': true, 'orders.canView': true },
    });
    const same = await t.staff('SAME', {
      own: { 'staff.canView': true, 'customers.canView': true },
    });
    for (const line of (await own(other.call, clerk.employee.id)).lines) {
      expect(line).not.toHaveProperty('ref');
    }
    expect(
      (await own(same.call, clerk.employee.id)).lines.find(
        (line) => line.action === 'customer.save',
      )?.ref,
    ).toMatchObject({ kind: 'customer', code: 'KH-1' });

    expect(seen.lines.find((line) => line.action === 'customer.save')?.ref).toMatchObject({
      kind: 'customer',
      code: 'KH-1',
    });
    expect(unseen.lines.map((line) => line.action)).toEqual(['employee.create', 'customer.save']);
    for (const line of unseen.lines) expect(line).not.toHaveProperty('ref');
    expect(JSON.stringify(seen)).not.toContain('Acme');
  });

  it('never reads another person’s acts, nor the root’s', async () => {
    const { t, person, clerk } = await clerkSetup();

    expect((await own(t.rootCall, person.id)).lines).toEqual([]);
    expect((await own(t.rootCall, clerk.employee.id)).lines).toHaveLength(2);
  });

  it('names the other person an act was on, and none for an act on oneself', async () => {
    const { clerk } = await clerkSetup();
    const doc = await personCalls.doc(clerk.call, clerk.employee.id);
    const reply = await clerk.call.send('PUT', employeeRoutes.one(clerk.employee.id), {
      version: doc.version,
      name: 'Clerk Own',
      extra: {},
    });
    expect(reply.statusCode).toBe(200);

    const page = await own(clerk.call, clerk.employee.id);

    expect(page.lines[0]).toMatchObject({ action: 'employee.save', changed: ['name'] });
    expect(page.lines[0]).not.toHaveProperty('target');
  });

  it('gives the passkey and QR lines to the root alone, and none on an item the company switched off', async () => {
    const { t, person, clerk } = await clerkSetup();
    await clientOf(audit).log(
      ['employee.passkey', 'employee.email'].map((action, n) => ({
        clientId: t.id,
        actorId: personActorId(clerk.employee.id),
        action: action as 'employee.passkey',
        targetId: person.id,
        memo: { by: clerk.employee.name, before: null, after: null, outcome: 'saved' },
        timestamp: new Date(NOW + n + 1).toISOString(),
      })),
    );
    const actions = async (call: Call) =>
      (await own(call, clerk.employee.id)).lines.map((line) => line.action);

    expect(await actions(t.rootCall)).toEqual([
      'employee.email',
      'employee.passkey',
      'employee.create',
      'customer.save',
    ]);
    expect(await actions(clerk.call)).toEqual([
      'employee.email',
      'employee.create',
      'customer.save',
    ]);
    await t.methods({ email: false, passkey: false });
    expect(await actions(t.rootCall)).toEqual(['employee.create', 'customer.save']);
  });

  it('comes in pages of twenty, and refuses a cursor of the other side', async () => {
    const { t, person } = await setup();
    await clientOf(audit).log(
      Array.from({ length: 24 }, (_, index) => ({
        clientId: t.id,
        actorId: personActorId(person.id),
        action: 'customer.save' as const,
        targetId: `rec-${index}`,
        memo: { by: 'Mai', before: null, after: null, outcome: 'saved' },
        timestamp: new Date(NOW + index).toISOString(),
      })),
    );
    const first = await own(t.rootCall, person.id);
    expect(first.lines).toHaveLength(HISTORY_PAGE);
    const second = await own(t.rootCall, person.id, `?after=${first.next}`);
    expect(second.lines).toHaveLength(4);
    expect(second.next).toBeNull();

    await clientOf(audit).log(
      Array.from({ length: 21 }, (_, index) => ({
        clientId: t.id,
        actorId: 'root',
        action: 'employee.code' as const,
        targetId: person.id,
        memo: { by: 'root', before: null, after: null, outcome: 'saved' },
        timestamp: new Date(NOW + 100 + index).toISOString(),
      })),
    );
    const done = await lines(t.rootCall, person.id);
    expect(done.next).not.toBeNull();
    expect((await historyBy(t.rootCall, person.id, `?after=${done.next}`)).statusCode).toBe(400);
  });

  it('answers whoever may see the staff, and 401, 403 and 404 to the rest', async () => {
    const { t, person } = await setup();
    const viewer = await t.staff('VIEWER', { own: { 'staff.canView': true } });
    const none = await t.staff('NONE');

    expect((await historyBy(viewer.call, person.id)).statusCode).toBe(200);
    expect((await historyBy(none.call, person.id)).statusCode).toBe(403);
    expect((await historyBy(t.as(''), person.id)).statusCode).toBe(401);
    expect((await historyBy(t.rootCall, 'nobody')).statusCode).toBe(404);
    expect((await historyBy(t.rootCall, person.id, '?after=!!')).statusCode).toBe(400);
  });
});

describe('A deleted person’s history is still read, with the delete as its newest line', () => {
  it('answers 200 for the root after the delete, the person gone from every other read', async () => {
    const { t, person, version } = await setup();

    const done = await t.rootCall.send('POST', employeeRoutes.delete(person.id), { version });

    expect(done.statusCode).toBe(200);
    expect(await personCalls.found(t.rootCall, person.id)).toBeUndefined();
    const page = await lines(t.rootCall, person.id);
    expect(page.lines.map((line) => line.action)).toEqual(['employee.delete', 'employee.create']);
  });
});

describe('A person’s own last acts are the session’s own, whoever they are', () => {
  const acts = (call: Call) => call.get(ROUTES.ownActs);
  const read = async (call: Call) => {
    const reply = await acts(call);
    expect(reply.statusCode).toBe(200);
    return ownActsReplySchema.parse(reply.json());
  };

  it('gives a person with no right at all their own acts and never another’s, the code of a record of a kind they may not open included', async () => {
    const { t } = await setup();
    const clerk = await t.staff('CLERK', {
      own: { 'staff.canCreate': true, 'customers.canEdit': true },
    });
    const customer = { id: newId(), code: 'KH-1', name: 'Acme', extra: {} };
    const { v } = await putInList(t.client, t.id, 'customers', customer);
    expect(
      (
        await clerk.call.send('PUT', customerRoutes.one(customer.id), {
          name: 'Acme 2',
          extra: {},
          version: v,
        })
      ).statusCode,
    ).toBe(200);
    const added = await personCalls.added(clerk.call, { name: 'Else', code: 'EMP-7' });
    const other = await t.staff('OTHER', { own: { 'staff.canView': true } });

    const page = await read(clerk.call);

    expect(page.lines.map((line) => line.action)).toEqual(['employee.create', 'customer.save']);
    expect(page.lines[0]?.target).toBe(added.employee.employee.id);
    expect(page.lines[1]?.ref).toMatchObject({ kind: 'customer', code: 'KH-1' });
    expect(JSON.stringify(page)).not.toMatch(/Acme|Else|EMP-7/);
    expect((await read(other.call)).lines).toEqual([]);
    expect((await read(t.rootCall)).lines.map((line) => line.id)).not.toContain(page.lines[0]?.id);
  });

  it('gives the root with no person the acts of root', async () => {
    const { t } = await setup();

    const page = await read(t.rootCall);

    expect(page.lines.map((line) => line.action)).toEqual(['employee.create']);
    expect(page.lines[0]).toHaveProperty('target');
  });

  it('answers the last ten, newest first, and reads past pages that give no line', async () => {
    const { t } = await setup();
    const log = (count: number, outcome: 'saved' | 'refused', from: number) =>
      clientOf(audit).log(
        Array.from({ length: count }, (_, index) => ({
          clientId: t.id,
          actorId: 'root',
          action: 'customer.save' as const,
          targetId: `rec-${from + index}`,
          memo: { by: 'root', before: null, after: null, outcome },
          timestamp: new Date(NOW + from + index).toISOString(),
        })),
      );
    await log(25, 'saved', 1000);
    await log(30, 'refused', 5000);

    const page = await read(t.rootCall);

    expect(page.lines).toHaveLength(OWN_ACTS);
    expect(page.lines.every((line) => line.action === 'customer.save')).toBe(true);
    const times = page.lines.map((line) => Date.parse(line.at));
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  it('reads on until ten when the first page gives some lines and the second the rest', async () => {
    const { t } = await setup();
    const log = (count: number, outcome: 'saved' | 'refused', from: number) =>
      clientOf(audit).log(
        Array.from({ length: count }, (_, index) => ({
          clientId: t.id,
          actorId: 'root',
          action: 'customer.save' as const,
          targetId: `rec-${from + index}`,
          memo: { by: 'root', before: null, after: null, outcome },
          timestamp: new Date(NOW + from + index).toISOString(),
        })),
      );
    await log(25, 'saved', 1000);
    await log(15, 'refused', 5000);

    const page = await read(t.rootCall);

    // the first page of twenty gives five lines, the second the five more
    expect(HISTORY_PAGE).toBe(20);
    expect(page.lines).toHaveLength(OWN_ACTS);
  });

  it('shows a person their own passkey acts where the company keeps passkeys, never another’s, and none where it keeps none', async () => {
    const { t, person } = await setup();
    const clerk = await t.staff('CLERK', { own: {} });
    await clientOf(audit).log(
      [
        ['employee.passkey', clerk.employee.id],
        ['employee.passkeyRemove', clerk.employee.id],
        ['employee.passkey', person.id],
        ['employee.qr', clerk.employee.id],
      ].map(([action, target], n) => ({
        clientId: t.id,
        actorId: personActorId(clerk.employee.id),
        action: action as 'employee.passkey',
        targetId: target,
        memo: { by: clerk.employee.name, before: null, after: null, outcome: 'saved' },
        timestamp: new Date(NOW + n + 1).toISOString(),
      })),
    );
    const actions = async (call: Call) => (await read(call)).lines.map((line) => line.action);

    expect(await actions(clerk.call)).toEqual(['employee.passkeyRemove', 'employee.passkey']);
    await t.methods({ passkey: false });
    expect(await actions(clerk.call)).toEqual([]);
  });

  it('is refused to no one signed in, and a 503 with no log or one that fails', async () => {
    const { t } = await setup();
    expect((await acts(t.as(''))).statusCode).toBe(401);
    const failing = (error: Error): ActivityClient => ({
      ...clientOf(audit),
      readActor: () => Promise.reject(error),
    });
    for (const activity of [
      null,
      failing(new ActivityError(500, 'broke')),
      failing(new Error('x')),
    ]) {
      const again = await setup(activity);
      const reply = await acts(again.t.rootCall);
      expect(reply.statusCode).toBe(503);
      expect(reply.body).not.toContain(audit.key);
    }
  });
});
