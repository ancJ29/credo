import { type CStorageClient, signInRoutes, staffCopySchema } from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { putPart } from '../../tests/settings';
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

describe('The staff copy a staff member is sent', () => {
  it('reads the settings record once, the guard’s read handed on to the copy', async () => {
    let reads = 0;
    const t = await staffTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        getRecord: (key) => (key.endsWith('.settings') && (reads += 1), client.getRecord(key)),
      }),
    });
    const clerk = await t.staff('CLERK', { own: { 'staff.canView': true } });
    reads = 0;

    await whole(clerk.call);

    expect(reads).toBe(1);
  });
});

describe('The staff copy is the setup and every person in one answer, or "no change" when the version the browser holds still stands', () => {
  it('answers the setup and every person in the order added, those who left too, when no version is sent', async () => {
    const t = await staffTenant(cs);
    await added(t.rootCall, { name: 'Second', code: 'EMP-2' });
    const first = await added(t.rootCall, { name: 'First', code: 'EMP-1' });
    await t.rootCall.send('POST', `/api/employees/${first.employee.employee.id}/archive`, {
      version: first.employee.version,
    });
    const answer = await whole(t.rootCall);
    expect(answer.data.people.map((p) => [p.employee.code, p.employee.archived])).toEqual([
      ['EMP-2', false],
      ['EMP-1', true],
    ]);
    expect(answer.data.setup).toMatchObject({ departments: [], positions: [], extra: {} });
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

  it('keeps the version after a colour or a group shown moves: they sit in the same record and are no part of the copy', async () => {
    const t = await staffTenant(cs);
    await added(t.rootCall);
    const { version } = await whole(t.rootCall);
    const company = { name: 'Acme', colour: '#2f7d6d', languages: ['vi'], defaultLanguage: 'vi' };
    const saved = await t.rootCall.send('PUT', '/api/config', { config: company, version: null });
    expect(saved.statusCode).toBe(200);
    const colour = await t.rootCall.send('PUT', '/api/config', {
      config: { ...company, colour: '#112233' },
      version: saved.json<{ version: string }>().version,
    });
    expect(colour.statusCode).toBe(200);
    await putPart(t.client, t.id, 'settings-shown', {
      branding: false,
      languages: true,
      staff: true,
    });
    expect(await copy(t.rootCall, version)).toEqual({ changed: false, version });
  });

  it('gives the old version the new setup after a switch or a sign-in method moves', async () => {
    const t = await staffTenant(cs);
    for (const change of [() => t.switches({ avatar: true }), () => t.methods({ qr: false })]) {
      const held = (await whole(t.rootCall)).version;
      await change();
      const next = await copy(t.rootCall, held);
      expect(next.changed).toBe(true);
      expect(next.version).not.toBe(held);
    }
  });

  it('is one answer under one version for everybody who may see personal items, the same people under a marked one for who may not, and a 401 to no one signed in', async () => {
    const t = await staffTenant(cs);
    await added(t.rootCall, { name: 'One' });
    const plain = await t.staff('PLAIN');
    const seeing = await t.staff('SEEING', { own: { 'staff.canSeePersonal': true } });
    const root = await whole(t.rootCall);
    expect(await whole(seeing.call)).toEqual(root);
    expect(await whole(plain.call)).toEqual({ ...root, version: `${root.version}.p` });
    expect((await t.as('nobody').get(ROUTE)).statusCode).toBe(401);
  });

  it('is sent whole again by another build, and only then', async () => {
    const t = await staffTenant(cs, { build: 'b1' });
    expect((await whole(t.rootCall)).version).toMatch(/\.b1$/);
  });

  it('holds no password’s hash, session, key, QR code or passkey', async () => {
    const t = await staffTenant(cs);
    await t.methods({ qr: true });
    const { employee, password } = await added(t.rootCall);
    const id = employee.employee.id;
    expect((await t.rootCall.send('POST', signInRoutes.issueQr(id))).statusCode).toBe(200);
    const body = JSON.stringify(await whole(t.rootCall));
    const list = JSON.stringify((await t.client.getRecord(t.keys.employees))?.data);
    const user = (await t.client.getRecord(t.keys.user(id)))?.data as { passwordHash: string };
    for (const held of [body, list]) {
      expect(held).not.toContain(password);
      expect(held).not.toContain(user.passwordHash);
      expect(held).not.toMatch(/hash|secret|generation|passwordAt|publicKey/i);
    }
  });

  it('refuses a version that is no version, and a query with more, with 400', async () => {
    const t = await staffTenant(cs);
    for (const version of ['nothing', 'a'.repeat(64), '', '.....', `${newId()}.b1`]) {
      expect((await t.rootCall.get(`${ROUTE}?version=${version}`)).statusCode, version).toBe(400);
    }
    const { version } = await whole(t.rootCall);
    expect((await t.rootCall.get(`${ROUTE}?version=${version}&other=1`)).statusCode).toBe(400);
  });

  it('sends a save that lands after the list was read at the next check', async () => {
    let late: (() => Promise<unknown>) | null = null;
    const t = await staffTenant(cs, {
      wrap: (client: CStorageClient) => ({
        ...client,
        listRecords: async (prefix, after) => {
          const page = await client.listRecords(prefix, after);
          // The sign-ins are listed after the version was read.
          if (late && prefix === t.keys.userPrefix) {
            const write = late;
            late = null;
            await write();
          }
          return page;
        },
      }),
    });
    await added(t.rootCall, { code: 'EMP-1' });
    late = () => added(t.rootCall, { code: 'LATE-1' });
    const answered = await whole(t.rootCall);
    const next = await copy(t.rootCall, answered.version);
    expect(next.changed).toBe(true);
    if (next.changed)
      expect(next.data.people.map((p) => p.employee.code)).toEqual(['EMP-1', 'LATE-1']);
  });
});
