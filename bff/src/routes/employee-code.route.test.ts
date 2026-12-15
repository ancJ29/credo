import { CStorageError, type CStorageClient } from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { personCalls, staffTenant } from '../../tests/staff';
import { movePerson, movingStaff, seedEmployee, signIn } from '../../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const { add, added, doc, codes, me } = personCalls;

describe('A code left empty is the next number under the company’s prefix and length (`USR-` and 4 digits until the root sets them), counted past every code ever given, people who left included', () => {
  it('numbers an add with no code `USR-0001`, then past the highest under the default prefix', async () => {
    const t = await staffTenant(cs);

    const first = await added(t.rootCall, { code: undefined });
    await added(t.rootCall, { code: 'USR-0007' });
    const next = await added(t.rootCall, { code: undefined });

    expect(first.employee.employee.code).toBe('USR-0001');
    expect(next.employee.employee.code).toBe('USR-0008');
    expect(
      (await signIn(t.app, { name: 'usr-0008', password: next.password as string })).response
        .statusCode,
    ).toBe(200);
  });

  it('numbers under the prefix and digits the root set, and past a person who left', async () => {
    const t = await staffTenant(cs);
    await t.setup({ numbering: { prefix: 'NV', digits: 3 } });
    const first = await added(t.rootCall, { code: 'NV009' });
    await t.rootCall.send('POST', `/api/employees/${first.employee.employee.id}/archive`, {
      version: first.employee.version,
    });

    const numbered = await added(t.rootCall, { code: undefined });

    expect(numbered.employee.employee.code).toBe('NV010');
  });

  it('numbers an add by someone allowed to add people, from the setup they were read with', async () => {
    const t = await staffTenant(cs);
    await t.setup({ numbering: { prefix: 'A-', digits: 2 } });
    const office = await t.staff('OFFICE', { own: { 'staff.canCreate': true } });

    const numbered = await added(office.call, { code: undefined });

    expect(numbered.employee.employee.code).toBe('A-01');
    expect(numbered.password).toBeNull();
  });

  it('takes the next number again when the one it counted is taken in between, each time the list moved under its write', async () => {
    let races = 0;
    const t = await staffTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        // Someone adds the person of that code by hand between the count and the write of the list.
        async putRecord(key, data, ifTag) {
          if (key.endsWith('.employees.list') && races > 0) {
            races -= 1;
            const written = (data as { records: { record: { code: string } }[] }).records.at(-1);
            await seedEmployee(client, t.id, { code: written!.record.code });
          }
          return await client.putRecord(key, data, ifTag);
        },
      }),
    });

    races = 2;
    const next = await added(t.rootCall, { code: undefined });

    expect(next.employee.employee.code).toBe('USR-0003');
    expect(await codes(t.rootCall)).toEqual(['USR-0001', 'USR-0002', 'USR-0003']);
  });
});

describe('Numbering counts past every code ever given', () => {
  it('never gives a number again that a code change freed', async () => {
    const t = await staffTenant(cs);
    await added(t.rootCall, { code: undefined, name: 'One' });
    const two = await added(t.rootCall, { code: undefined, name: 'Two' });
    const moved = await t.rootCall.send('PUT', `/api/employees/${two.employee.employee.id}/code`, {
      version: two.employee.version,
      code: 'BOSS',
    });
    expect(moved.statusCode).toBe(200);

    const next = await added(t.rootCall, { code: undefined, name: 'Three' });

    expect(next.employee.employee.code).toBe('USR-0003');
  });

  it('never gives a number again that a typed code held before a code change freed it', async () => {
    const t = await staffTenant(cs);
    await added(t.rootCall, { code: 'USR-0001', name: 'One' });
    const two = await added(t.rootCall, { code: 'USR-0002', name: 'Two' });
    const moved = await t.rootCall.send('PUT', `/api/employees/${two.employee.employee.id}/code`, {
      version: two.employee.version,
      code: 'BOSS',
    });
    expect(moved.statusCode).toBe(200);

    const next = await added(t.rootCall, { code: undefined, name: 'Three' });

    expect(next.employee.employee.code).toBe('USR-0003');
  });

  it('leaves the numbering alone when the code freed is not under the prefix', async () => {
    const t = await staffTenant(cs);
    const boss = await added(t.rootCall, { code: 'BOSS' });

    await t.rootCall.send('PUT', `/api/employees/${boss.employee.employee.id}/code`, {
      version: boss.employee.version,
      code: 'ZED',
    });

    expect((await t.client.getRecord(t.keys.employees))?.data).toMatchObject({
      numbering: { 'USR-': 0 },
    });
  });

  it('answers 503 and changes nothing when the list moves at every try to write the new code', async () => {
    let busy = false;
    const t = await staffTenant(cs, { wrap: movingStaff(() => busy) });
    const reply = await added(t.rootCall, { code: 'USR-0005' });
    busy = true;

    const changed = await t.rootCall.send(
      'PUT',
      `/api/employees/${reply.employee.employee.id}/code`,
      { version: reply.employee.version, code: 'NEW-1' },
    );

    expect(changed.statusCode).toBe(503);
    expect((await doc(t.rootCall, reply.employee.employee.id)).employee.code).toBe('USR-0005');
  });

  it('counts each prefix on its own, and a prefix come back to goes on from its last number', async () => {
    const t = await staffTenant(cs);
    await added(t.rootCall, { code: undefined });
    const two = await added(t.rootCall, { code: undefined });
    await t.rootCall.send('PUT', `/api/employees/${two.employee.employee.id}/code`, {
      version: two.employee.version,
      code: 'BOSS',
    });
    await t.setup({ numbering: { prefix: 'NV', digits: 3 } });
    expect((await added(t.rootCall, { code: undefined })).employee.employee.code).toBe('NV001');
    await t.setup({ numbering: { prefix: 'USR-', digits: 4 } });

    expect((await added(t.rootCall, { code: undefined })).employee.employee.code).toBe('USR-0003');
  });

  it('takes the next number when two adds read the same last number, each person getting their own', async () => {
    const t = await staffTenant(cs);
    const [a, b] = await Promise.all([
      added(t.rootCall, { code: undefined, name: 'A' }),
      added(t.rootCall, { code: undefined, name: 'B' }),
    ]);

    expect([a, b].map((reply) => reply.employee.employee.code).sort()).toEqual([
      'USR-0001',
      'USR-0002',
    ]);
  });

  it('answers 503 after three tries when the list moves at every one', async () => {
    let busy = false;
    const t = await staffTenant(cs, { wrap: movingStaff(() => busy) });
    busy = true;

    expect((await add(t.rootCall, { code: undefined })).statusCode).toBe(503);
    busy = false;
    expect(await codes(t.rootCall)).toEqual([]);
  });

  it('draws its number in the write that adds the person: one write of the list holds both', async () => {
    const lists: unknown[] = [];
    const t = await staffTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        putRecord: async (key, data, ifTag) => {
          if (key.endsWith('.employees.list')) lists.push(data);
          return await client.putRecord(key, data, ifTag);
        },
      }),
    });
    await added(t.rootCall, { code: undefined });
    expect(lists).toEqual([
      {
        numbering: { 'USR-': 1 },
        records: [
          {
            v: expect.any(String) as string,
            record: expect.objectContaining({ code: 'USR-0001' }) as object,
          },
        ],
      },
    ]);
  });

  it('is moved by no number of ten figures or more, a phone or an identity card typed as a code: the automatic codes go on', async () => {
    const t = await staffTenant(cs);
    await added(t.rootCall, { code: 'USR-0901234567' });
    await added(t.rootCall, { code: 'USR-9999999999999999' });

    const next = await added(t.rootCall, { code: undefined, name: 'Next' });

    expect(next.employee.employee.code).toBe('USR-0001');
    expect((await added(t.rootCall, { code: undefined })).employee.employee.code).toBe('USR-0002');
  });
});

describe('A numbered code lost to a store that cannot answer', () => {
  it('answers 503 and writes no person when c-storage fails on the list, and tries no other number', async () => {
    let fail = false;
    let tries = 0;
    const t = await staffTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        async putRecord(key, data, ifTag) {
          if (fail && key.endsWith('.employees.list')) {
            tries++;
            throw new CStorageError(503, 'down');
          }
          return await client.putRecord(key, data, ifTag);
        },
      }),
    });
    fail = true;

    const failed = await add(t.rootCall, { code: undefined });
    fail = false;

    expect(failed.statusCode).toBe(503);
    // A store that does not answer is not a lost race: no other number is tried.
    expect(tries).toBe(1);
    expect(await codes(t.rootCall)).toEqual([]);
  });
});

describe('The root changes a person’s code: from then on they sign in with the new one, nobody is signed out, and nothing that names the person changes', () => {
  const change = (call: Parameters<typeof add>[0], id: string, version: string, code: string) =>
    call.send('PUT', `/api/employees/${id}/code`, { version, code });

  it('gives the person the new code, the same password, the same id and the same sign-in record, and frees the old code for another', async () => {
    const t = await staffTenant(cs);
    const reply = await added(t.rootCall, { code: 'EMP-1' });
    const id = reply.employee.employee.id;
    const password = reply.password as string;
    const record = await t.client.getRecord(t.keys.user(id));

    const changed = await change(t.rootCall, id, reply.employee.version, 'new-1');

    expect(changed.statusCode).toBe(200);
    expect(changed.json()).toMatchObject({
      employee: { id, code: 'NEW-1' },
      signIn: { name: 'NEW-1', ready: true },
    });
    expect((await signIn(t.app, { name: 'new-1', password })).response.statusCode).toBe(200);
    expect((await signIn(t.app, { name: 'EMP-1', password })).response.statusCode).toBe(401);
    // One write of the list, and nothing of the sign-in written.
    expect(await t.client.getRecord(t.keys.user(id))).toEqual(record);
    expect((await doc(t.rootCall, id)).employee.code).toBe('NEW-1');
    // The old code is free again, and is the other person's.
    const other = await added(t.rootCall, { code: 'EMP-1', name: 'Another' });
    expect(
      (await signIn(t.app, { name: 'EMP-1', password: other.password as string })).response
        .statusCode,
    ).toBe(200);
    expect((await signIn(t.app, { name: 'EMP-1', password })).response.statusCode).toBe(401);
  });

  it('signs nobody out: a session on each device stays, and so does the person’s password', async () => {
    const t = await staffTenant(cs);
    const reply = await added(t.rootCall, { code: 'EMP-1' });
    const pc = await signIn(t.app, { name: 'EMP-1', password: reply.password as string });
    const phone = await signIn(
      t.app,
      { name: 'EMP-1', password: reply.password as string },
      'device-bbbb-0002',
    );

    await change(t.rootCall, reply.employee.employee.id, reply.employee.version, 'NEW-1');

    expect((await me(t, pc.body.authId)).statusCode).toBe(200);
    expect((await me(t, phone.body.authId, 'device-bbbb-0002')).statusCode).toBe(200);
  });

  it('refuses a code taken in any case, by a person who left or was deleted too, and ROOT in any case: 409 marked code-taken with no newer person, and changes nothing', async () => {
    const t = await staffTenant(cs);
    const reply = await added(t.rootCall, { code: 'EMP-1' });
    const other = await added(t.rootCall, { code: 'EMP-2' });
    const gone = await added(t.rootCall, { code: 'EMP-3' });
    await t.rootCall.send('POST', `/api/employees/${other.employee.employee.id}/archive`, {
      version: other.employee.version,
    });
    await t.rootCall.send('POST', `/api/employees/${gone.employee.employee.id}/delete`, {
      version: gone.employee.version,
    });

    for (const code of ['emp-2', 'EMP-3', 'root', 'ROOT', ' Root ']) {
      const refused = await change(
        t.rootCall,
        reply.employee.employee.id,
        reply.employee.version,
        code,
      );
      expect(refused.statusCode, code).toBe(409);
      expect(refused.json(), code).toEqual({ error: 'That code is taken', details: 'code-taken' });
    }

    expect((await doc(t.rootCall, reply.employee.employee.id)).employee.code).toBe('EMP-1');
    expect(
      (await signIn(t.app, { name: 'EMP-1', password: reply.password as string })).response
        .statusCode,
    ).toBe(200);
  });

  it('answers a version that moved 409 with the newer person, and writes nothing', async () => {
    const t = await staffTenant(cs);
    const reply = await added(t.rootCall, { code: 'EMP-1' });
    const id = reply.employee.employee.id;
    await t.rootCall.send('PUT', `/api/employees/${id}`, {
      version: reply.employee.version,
      name: 'Renamed',
      extra: {},
    });
    const list = await t.client.getRecord(t.keys.employees);

    const stale = await change(t.rootCall, id, reply.employee.version, 'NEW-1');

    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ current: { employee: { id, name: 'Renamed' } } });
    expect(await t.client.getRecord(t.keys.employees)).toEqual(list);
  });

  it('answers 409 with the newer person when the person moves between the read and the write', async () => {
    let move: () => Promise<unknown> = () => Promise.resolve();
    const t = await staffTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        async getRecord(key) {
          const found = await client.getRecord(key);
          if (key.endsWith('.employees.list')) await move();
          return found;
        },
      }),
    });
    const reply = await added(t.rootCall, { code: 'EMP-1' });
    const id = reply.employee.employee.id;
    move = async () => {
      move = () => Promise.resolve();
      await movePerson(t.client, t.id, id, { name: 'Moved' });
    };

    const lost = await change(t.rootCall, id, reply.employee.version, 'NEW-1');

    expect(lost.statusCode).toBe(409);
    expect(lost.json()).toMatchObject({ current: { employee: { name: 'Moved', code: 'EMP-1' } } });
  });

  it('is judged where the list is written: a code another person took between the read and the write is refused, by the list’s version, and the first holds it', async () => {
    let race = false;
    const t = await staffTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        async putRecord(key, data, ifTag) {
          if (race && key.endsWith('.employees.list')) {
            race = false;
            await seedEmployee(client, t.id, { code: 'NEW-1', name: 'First' });
          }
          return await client.putRecord(key, data, ifTag);
        },
      }),
    });
    const reply = await added(t.rootCall, { code: 'EMP-1' });
    race = true;

    const lost = await change(
      t.rootCall,
      reply.employee.employee.id,
      reply.employee.version,
      'NEW-1',
    );

    expect(lost.statusCode).toBe(409);
    expect(lost.json()).toEqual({ error: 'That code is taken', details: 'code-taken' });
    expect((await doc(t.rootCall, reply.employee.employee.id)).employee.code).toBe('EMP-1');
  });

  it('is the root’s alone, 403 to someone with every permission, and a person who left, no one, a version that is no tag and a code that is no code are refused', async () => {
    const t = await staffTenant(cs);
    const boss = await t.staff('BOSS', {
      own: {
        'staff.canView': true,
        'staff.canCreate': true,
        'staff.canEdit': true,
        'staff.canDelete': true,
      },
    });
    const reply = await added(t.rootCall, { code: 'EMP-1' });
    const id = reply.employee.employee.id;
    const gone = await added(t.rootCall, { code: 'EMP-2' });
    const archived = await t.rootCall.send(
      'POST',
      `/api/employees/${gone.employee.employee.id}/archive`,
      {
        version: gone.employee.version,
      },
    );

    expect((await change(boss.call, id, reply.employee.version, 'NEW-1')).statusCode).toBe(403);
    expect(
      (
        await change(
          t.rootCall,
          gone.employee.employee.id,
          archived.json<{ version: string }>().version,
          'NEW-2',
        )
      ).statusCode,
    ).toBe(409);
    expect((await change(t.rootCall, newId(), reply.employee.version, 'NEW-1')).statusCode).toBe(
      404,
    );
    expect((await change(t.rootCall, id, 'not a tag', 'NEW-1')).statusCode).toBe(400);
    expect((await change(t.rootCall, id, reply.employee.version, 'no code!')).statusCode).toBe(400);
    expect((await doc(t.rootCall, id)).employee.code).toBe('EMP-1');
  });

  it('answers the person as they are, writing nothing, when the code is the one they hold', async () => {
    const t = await staffTenant(cs);
    const reply = await added(t.rootCall, { code: 'EMP-1' });

    const same = await change(
      t.rootCall,
      reply.employee.employee.id,
      reply.employee.version,
      'emp-1',
    );

    expect(same.statusCode).toBe(200);
    expect(same.json()).toMatchObject({ version: reply.employee.version });
  });

  it('leaves the old code signing in when the write of the list fails, and a retry is as the first, with no minute to wait', async () => {
    let fail = false;
    const t = await staffTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        async putRecord(key, data, ifTag) {
          if (fail && key.endsWith('.employees.list')) throw new CStorageError(503, 'down');
          return await client.putRecord(key, data, ifTag);
        },
      }),
    });
    const reply = await added(t.rootCall, { code: 'EMP-1' });
    fail = true;

    const failed = await change(
      t.rootCall,
      reply.employee.employee.id,
      reply.employee.version,
      'NEW-1',
    );
    fail = false;

    expect(failed.statusCode).toBe(503);
    expect(
      (await signIn(t.app, { name: 'EMP-1', password: reply.password as string })).response
        .statusCode,
    ).toBe(200);
    expect(
      (await signIn(t.app, { name: 'NEW-1', password: reply.password as string })).response
        .statusCode,
    ).toBe(401);
    // Nothing was held for the new code, so another person may have it at once, and so may a retry.
    expect((await add(t.rootCall, { code: 'NEW-1', name: 'Other' })).statusCode).toBe(201);
    expect(
      (await change(t.rootCall, reply.employee.employee.id, reply.employee.version, 'NEW-2'))
        .statusCode,
    ).toBe(200);
  });

  it('goes away and comes back to its code with no session ended and no record written', async () => {
    const t = await staffTenant(cs);
    const reply = await added(t.rootCall, { code: 'EMP-1' });
    const id = reply.employee.employee.id;
    const session = await signIn(t.app, { name: 'EMP-1', password: reply.password as string });
    const record = await t.client.getRecord(t.keys.user(id));
    const away = await change(t.rootCall, id, reply.employee.version, 'NEW-1');
    const back = await change(t.rootCall, id, away.json<{ version: string }>().version, 'EMP-1');

    expect(back.statusCode).toBe(200);
    expect((await me(t, session.body.authId)).statusCode).toBe(200);
    expect(await codes(t.rootCall)).toEqual(['EMP-1']);
    expect(await t.client.getRecord(t.keys.user(id))).toEqual(record);
  });
});
