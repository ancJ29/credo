import { randomUUID } from 'node:crypto';
import { type CStorageClient, recordKeys, staffCopySchema } from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { personCalls, staffTenant } from '../../tests/staff';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const { added } = personCalls;
type Tenant = Awaited<ReturnType<typeof staffTenant>>;
type Call = Tenant['rootCall'];

const ROUTE = '/api/copies/staff';
const image = `data:image/png;base64,${Buffer.alloc(100, 1).toString('base64')}`;

/** The copy a call is sent, parsed; the status must be 200. */
async function copy(call: Call, version?: string) {
  const reply = await call.get(version === undefined ? ROUTE : `${ROUTE}?version=${version}`);
  expect(reply.statusCode).toBe(200);
  return staffCopySchema.parse(reply.json());
}

/** The whole answer, and the version it is at. */
async function whole(call: Call) {
  const answer = await copy(call);
  if (!answer.changed) throw new Error('a call with no version is answered whole');
  return answer;
}

describe('The staff copy is the setup and every person in one answer, or "no change" when the version the browser holds still stands', () => {
  it('answers the setup and every person in code order, those who left too, when no version is sent', async () => {
    const t = await staffTenant(cs);
    await added(t.rootCall, { name: 'Second', code: 'EMP-2' });
    const first = await added(t.rootCall, { name: 'First', code: 'EMP-1' });
    await t.rootCall.send('POST', `/api/employees/${first.employee.employee.id}/archive`, {
      version: first.employee.version,
    });
    const answer = await whole(t.rootCall);
    expect(answer.data.people.map((p) => [p.employee.code, p.employee.archived])).toEqual([
      ['EMP-1', true],
      ['EMP-2', false],
    ]);
    expect(answer.data.setup).toEqual({ departments: [], positions: [], extra: {} });
    // each person as the person's own page reads them
    for (const person of answer.data.people) {
      expect(person).toEqual(await personCalls.doc(t.rootCall, person.employee.id));
    }
  });

  it('answers "no change" to the version just given, without listing a record', async () => {
    const lists: string[] = [];
    const t = await staffTenant(cs, {
      wrap: (client) => ({
        ...client,
        listRecords: (prefix, after) => {
          lists.push(prefix);
          return client.listRecords(prefix, after);
        },
      }),
    });
    await added(t.rootCall);
    const { version } = await whole(t.rootCall);
    lists.length = 0;
    expect(await copy(t.rootCall, version)).toEqual({ changed: false, version });
    expect(lists).toEqual([]);
  });

  it('gives the old version the new list after a save, an add, an archive, a password and a setup saved', async () => {
    const t = await staffTenant(cs);
    const person = await added(t.rootCall);
    const id = person.employee.employee.id;
    const changes: (() => Promise<unknown>)[] = [
      async () =>
        t.rootCall.send('PUT', `/api/employees/${id}`, {
          version: (await personCalls.doc(t.rootCall, id)).version,
          name: 'Renamed',
          extra: {},
        }),
      () => personCalls.added(t.rootCall, { code: 'EMP-2' }),
      async () =>
        t.rootCall.send('POST', `/api/employees/${id}/archive`, {
          version: (await personCalls.doc(t.rootCall, id)).version,
        }),
      () => t.rootCall.send('PUT', `/api/employees/${id}/password`, { password: 'TypedPass1!' }),
      () => t.setup({ departments: [{ name: 'Sales', permissions: {}, extra: {} }] }),
    ];
    for (const change of changes) {
      const held = (await whole(t.rootCall)).version;
      await change();
      const next = await copy(t.rootCall, held);
      expect(next.changed).toBe(true);
      expect(next.version).not.toBe(held);
    }
  });

  it('keeps the version after a photo is saved: a photo is no part of the copy', async () => {
    const t = await staffTenant(cs);
    // the photo is credo's switch: on before the version is read, since a switch moves it
    await t.switches({ avatar: true });
    const id = (await added(t.rootCall)).employee.employee.id;
    const { version } = await whole(t.rootCall);
    const saved = await t.rootCall.send('PUT', `/api/employees/${id}/photo`, {
      photo: image,
      version: '',
    });
    expect(saved.statusCode).toBe(200);
    expect(await copy(t.rootCall, version)).toEqual({ changed: false, version });
  });

  it('gives the root and an office manager different versions, and a right changed in the setup moves the manager’s', async () => {
    const t = await staffTenant(cs);
    const manager = await t.staff('MANAGER', { own: { 'staff.canView': true } });
    const forRoot = (await whole(t.rootCall)).version;
    const forManager = (await whole(manager.call)).version;
    expect(forManager).not.toBe(forRoot);
    const held = (await t.setup({})).setup.departments;
    const setup = await t.setup({
      departments: [...held, { name: 'Office', permissions: { 'staff.canEdit': true }, extra: {} }],
    });
    expect(setup.setup.departments).toHaveLength(2);
    const after = await copy(manager.call, forManager);
    expect(after.changed).toBe(true);
    expect(after.version).not.toBe(forManager);
  });

  it('refuses someone without staff.canView with 403 before any record is read, and a version that is no tag with 400', async () => {
    const reads: string[] = [];
    const t = await staffTenant(cs, {
      wrap: (client) => ({
        ...client,
        listRecords: (prefix, after) => {
          reads.push(prefix);
          return client.listRecords(prefix, after);
        },
        listTag: (prefix) => {
          reads.push(prefix);
          return client.listTag(prefix);
        },
      }),
    });
    const plain = await t.staff('PLAIN', { own: { 'staff.canCreate': true } });
    reads.length = 0;
    expect((await plain.call.get(ROUTE)).statusCode).toBe(403);
    expect(reads).toEqual([]);
    for (const version of ['nothing', 'A'.repeat(64), '']) {
      expect((await t.rootCall.get(`${ROUTE}?version=${version}`)).statusCode, version).toBe(400);
    }
    expect((await t.rootCall.get(`${ROUTE}?version=${'a'.repeat(64)}&other=1`)).statusCode).toBe(
      400,
    );
  });

  it('sends a save that lands after the list was read at the next check', async () => {
    let late: (() => Promise<unknown>) | null = null;
    const t = await staffTenant(cs, {
      wrap: (client: CStorageClient) => ({
        ...client,
        listRecords: async (prefix, after) => {
          const page = await client.listRecords(prefix, after);
          if (late && prefix.endsWith('.employee.')) {
            const write = late;
            late = null;
            await write();
          }
          return page;
        },
      }),
    });
    await added(t.rootCall, { code: 'EMP-1' });
    late = () =>
      t.client.putRecord(keys(t).employee(randomUUID()), {
        id: randomUUID(),
        code: 'LATE-1',
        name: 'Late',
        department: null,
        position: null,
        permissions: {},
        archived: false,
        extra: {},
      });
    const answered = await whole(t.rootCall);
    expect(answered.data.people.map((p) => p.employee.code)).toEqual(['EMP-1']);
    const next = await copy(t.rootCall, answered.version);
    expect(next.changed).toBe(true);
    if (next.changed)
      expect(next.data.people.map((p) => p.employee.code)).toEqual(['EMP-1', 'LATE-1']);
  });
});

const keys = (t: Tenant) => recordKeys.tenant(t.id);
