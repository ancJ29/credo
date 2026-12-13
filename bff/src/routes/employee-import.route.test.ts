import { randomUUID } from 'node:crypto';
import {
  CStorageError,
  type CStorageClient,
  importEmployeesReplySchema,
  IMPORT_CALL_ROWS,
  IMPORT_ROUTE,
  storedUserSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { recordingActivity } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { personCalls, staffTenant } from '../../tests/staff';
import { seedEmployee, signIn, storedPeople } from '../../tests/tenant';
import { ADD_MAX_MS } from '../records/sign-ins';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const { added, doc, codes } = personCalls;

type Tenant = Awaited<ReturnType<typeof staffTenant>>;

/** The root's import of rows; an answer that is not a 200 fails on its status. */
async function imported(t: Tenant, rows: unknown[]) {
  const reply = await t.rootCall.send('POST', IMPORT_ROUTE, { rows });
  expect(reply.statusCode).toBe(200);
  return importEmployeesReplySchema.parse(reply.json()).results;
}

const row = (over: object = {}) => ({ name: 'Mai Linh', extra: {}, ...over });

describe('Only the root imports staff: no permission allows it, and the server checks it', () => {
  it('refuses a person who may add staff, 403, and one not signed in, 401, and adds no one', async () => {
    const t = await staffTenant(cs);
    const office = await t.staff('OFFICE', {
      own: { 'staff.canCreate': true, 'staff.canView': true },
    });

    const refused = await office.call.send('POST', IMPORT_ROUTE, {
      rows: [row({ code: 'NEW-1' })],
    });
    const unknown = await t.app.inject({
      method: 'POST',
      url: IMPORT_ROUTE,
      payload: { rows: [row()] },
      headers: { 'x-client': 'acme-co' },
    });

    expect(refused.statusCode).toBe(403);
    expect(unknown.statusCode).toBe(401);
    expect(await codes(t.rootCall)).toEqual(['OFFICE']);
  });
});

describe('A row carries a short name and personal items, kept as an add by hand keeps them', () => {
  it('stores them typed, only those the company keeps, and refuses an ID card that is not 12 digits', async () => {
    const t = await staffTenant(cs);
    await t.switches({ shortName: true, idCard: true, licence: true, address: true });

    const results = await imported(t, [
      row({
        code: 'NV-1',
        shortName: 'Lan',
        personal: {
          idCard: '000123456789',
          licence: { number: 'B200123', class: 'B2', expires: '2030-05-01' },
          birthDate: '1990-02-03',
          address: '12 Lê Lợi',
        },
      }),
      row({ code: 'NV-2', personal: { idCard: '1234' } }),
    ]);

    expect(results.map((result) => result.kind)).toEqual(['added', 'refused']);
    const first = results[0];
    if (first.kind !== 'added') throw new Error('a row that holds is added');
    const [stored] = await storedPeople(t.client, t.id);
    // the birth date is switched off, so it is not kept
    expect(stored).toMatchObject({
      shortName: 'Lan',
      personal: {
        idCard: '000123456789',
        licence: { number: 'B200123', class: 'B2', expires: '2030-05-01' },
        address: '12 Lê Lợi',
      },
    });
    expect(stored).not.toHaveProperty('personal.birthDate');
  });
});

describe('The rows that hold are added as people without a sign-in, each through the same checks as one added by hand', () => {
  it('adds each row as a person with no password, in the order sent, and answers each with the person', async () => {
    const t = await staffTenant(cs);

    const results = await imported(t, [
      row({ code: 'nv-1', name: 'One', extra: { note: 'a' } }),
      row({ code: 'NV-2', name: 'Two' }),
    ]);

    expect(results.map((result) => result.kind)).toEqual(['added', 'added']);
    const [one, two] = results.map((result) =>
      result.kind === 'added' ? result.employee : (undefined as never),
    );
    expect(one).toMatchObject({ code: 'NV-1', name: 'One', extra: { note: 'a' }, archived: false });
    expect(two).toMatchObject({ code: 'NV-2', name: 'Two' });
    expect(await codes(t.rootCall)).toEqual(['NV-1', 'NV-2']);
    expect((await doc(t.rootCall, one.id)).signIn).toEqual({ name: 'NV-1', ready: false });
    const stored = storedUserSchema.parse((await t.client.getRecord(t.keys.user('nv-1')))?.data);
    expect(stored).toMatchObject({ passwordHash: null, root: false, employeeId: one.id });
    expect(
      (await signIn(t.app, { name: 'NV-1', password: 'any password at all' })).response.statusCode,
    ).toBe(401);
  });

  it('links a department and a position by the id the setup minted, with their names', async () => {
    const t = await staffTenant(cs);
    const saved = await t.setup({
      departments: [{ name: 'Sales', permissions: {}, extra: {} }],
      positions: [{ name: 'Lead', permissions: {}, extra: {} }],
    });
    const department = saved.setup.departments[0];
    const position = saved.setup.positions[0];

    const [result] = await imported(t, [
      row({ code: 'NV-1', departmentId: department.id, positionId: position.id }),
    ]);

    expect(result).toMatchObject({
      kind: 'added',
      employee: {
        department: { id: department.id, name: 'Sales' },
        position: { id: position.id, name: 'Lead' },
      },
    });
  });

  it('numbers a row with no code past a code typed by an earlier row of the call, one after another in the order sent', async () => {
    const t = await staffTenant(cs);
    const first = await added(t.rootCall, { code: undefined });
    await t.rootCall.send('PUT', `/api/employees/${first.employee.employee.id}/code`, {
      version: first.employee.version,
      code: 'BOSS',
    });

    // A numbered row first, so the call's list is read before the code is typed.
    const results = await imported(t, [row(), row({ code: 'EMP-0005' }), row(), row()]);

    expect(
      results.map((result) => (result.kind === 'added' ? result.employee.code : result.reason)),
    ).toEqual(['EMP-0002', 'EMP-0005', 'EMP-0006', 'EMP-0007']);
    expect(await codes(t.rootCall)).toEqual([
      'BOSS',
      'EMP-0002',
      'EMP-0005',
      'EMP-0006',
      'EMP-0007',
    ]);
  });

  it('never numbers a row with a freed number: a code a change freed counts as given', async () => {
    const t = await staffTenant(cs);
    const first = await added(t.rootCall, { code: undefined });
    expect(first.employee.employee.code).toBe('EMP-0001');
    await t.rootCall.send('PUT', `/api/employees/${first.employee.employee.id}/code`, {
      version: first.employee.version,
      code: 'BOSS',
    });

    const results = await imported(t, [row(), row()]);

    expect(
      results.map((result) => (result.kind === 'added' ? result.employee.code : result.reason)),
    ).toEqual(['EMP-0002', 'EMP-0003']);
  });

  it('writes the rows of a call once, however many they are, the last number drawn with them', async () => {
    const writes: string[] = [];
    const t = await staffTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        putRecord: async (key, data, ifTag) => {
          if (key.endsWith('.employees.list')) writes.push(JSON.stringify(data));
          return await client.putRecord(key, data, ifTag);
        },
      }),
    });

    await imported(t, [row(), row(), row({ code: 'NV-1' }), row()]);

    expect(writes).toHaveLength(1);
    expect(JSON.parse(writes[0])).toMatchObject({ numbering: { 'EMP-': 3 } });
    // a call none of whose rows hold writes nothing
    await imported(t, [row({ code: 'NV-1' })]);
    expect(writes).toHaveLength(1);
  });

  it('numbers a row past codes typed by hand while the call runs: the list is read again on a code taken meanwhile', async () => {
    let armed = 0;
    const t = await staffTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        async tags(names) {
          const tags = await client.tags(names);
          if (armed && names[0].endsWith('.employees.list') && --armed === 0) {
            for (const code of ['EMP-0001', 'EMP-0002', 'EMP-0003'])
              await added(t.rootCall, { code });
          }
          return tags;
        },
      }),
    });
    // The call's own read of the list comes first; then three codes are typed by hand, which it lacks.
    armed = 1;

    const results = await imported(t, [row()]);

    expect(
      results.map((result) => (result.kind === 'added' ? result.employee.code : result.reason)),
    ).toEqual(['EMP-0004']);
  });

  it('refuses a row whose code is taken, in the company or by an earlier row of the call, and adds the rest', async () => {
    const t = await staffTenant(cs);
    await seedEmployee(t.client, t.id, { code: 'EMP-1', name: 'Held' });

    const results = await imported(t, [
      row({ code: 'emp-1' }),
      row({ code: 'NV-1', name: 'First' }),
      row({ code: 'NV-1', name: 'Second' }),
      row({ code: 'NV-2' }),
    ]);

    expect(results.map((result) => (result.kind === 'added' ? 'added' : result.reason))).toEqual([
      'taken',
      'added',
      'taken',
      'added',
    ]);
    expect(await codes(t.rootCall)).toEqual(['EMP-1', 'NV-1', 'NV-2']);
    const kept = await storedPeople(t.client, t.id);
    expect(kept.find((person) => person.code === 'NV-1')?.name).toBe('First');
    expect(kept.find((person) => person.code === 'EMP-1')?.name).toBe('Held');
  });

  it('refuses a row the add would refuse as invalid, a department the setup lacks or a code or name that is no good, and writes nothing for it', async () => {
    const t = await staffTenant(cs);
    const unknown = newId();

    const results = await imported(t, [
      row({ code: 'NV-1', departmentId: unknown }),
      row({ code: 'NV-2', positionId: unknown }),
      row({ code: 'has space' }),
      { extra: {}, code: 'NV-3' },
      row({ code: 'NV-4', password: 'x' }),
      'a row that is no object',
      row({ code: 'NV-5' }),
    ]);

    expect(results.map((result) => (result.kind === 'added' ? 'added' : result.reason))).toEqual([
      'invalid',
      'invalid',
      'invalid',
      'invalid',
      'invalid',
      'invalid',
      'added',
    ]);
    expect(await codes(t.rootCall)).toEqual(['NV-5']);
    expect(await t.client.getRecord(t.keys.user('nv-1'))).toBeNull();
  });

  it('answers 400 to a call with no rows, with more than a call’s 100, or with a key it does not know, and adds no one', async () => {
    const t = await staffTenant(cs);
    const send = (payload: unknown) => t.rootCall.send('POST', IMPORT_ROUTE, payload);

    const many = Array.from({ length: IMPORT_CALL_ROWS + 1 }, (_, at) => row({ code: `NV-${at}` }));
    const answers = await Promise.all([
      send({ rows: [] }),
      send({ rows: many }),
      send({ rows: [row()], extra: 1 }),
      send({}),
      send(undefined),
    ]);

    expect(answers.map((answer) => answer.statusCode)).toEqual([400, 400, 400, 400, 400]);
    expect(await codes(t.rootCall)).toEqual([]);
  });

  it('takes a whole call of 100 rows', async () => {
    const t = await staffTenant(cs);

    const results = await imported(
      t,
      Array.from({ length: IMPORT_CALL_ROWS }, (_, at) => row({ code: `NV-${at}` })),
    );

    expect(results.filter((result) => result.kind === 'added')).toHaveLength(IMPORT_CALL_ROWS);
    expect(await codes(t.rootCall)).toHaveLength(IMPORT_CALL_ROWS);
  });
});

describe('A row that fails other than by a refusal is its own result, busy, and the call goes on: each call answers one result per row', () => {
  it('answers a row whose code may be a running add’s as busy, and adds the rows before and after it', async () => {
    const t = await staffTenant(cs);
    // A claim no person names back, younger than the longest an add runs.
    await t.client.putRecord(t.keys.user('nv-2'), {
      passwordHash: null,
      root: false,
      employeeId: newId(),
      passwordAt: t.time.now(),
      generation: randomUUID(),
    });

    const results = await imported(t, [
      row({ code: 'NV-1' }),
      row({ code: 'NV-2' }),
      row({ code: 'NV-3' }),
    ]);

    expect(results.map((result) => result.kind === 'added' || result.reason)).toEqual([
      true,
      'busy',
      true,
    ]);
    expect(await codes(t.rootCall)).toEqual(['NV-1', 'NV-3']);
  });

  it('adds none of a call the store fails in, a 503 to be sent again whole', async () => {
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
    const rows = [row({ code: 'NV-1' }), row()];
    fail = true;
    expect((await t.rootCall.send('POST', IMPORT_ROUTE, { rows })).statusCode).toBe(503);
    fail = false;
    expect(await codes(t.rootCall)).toEqual([]);
    // its names may still be a running call's, and are then free
    const soon = await imported(t, rows.slice(0, 1));
    expect(soon).toEqual([{ kind: 'refused', reason: 'busy' }]);
    t.time.advance(ADD_MAX_MS + 1);
    expect((await imported(t, rows)).map(({ kind }) => kind)).toEqual(['added', 'added']);
  });

  it('answers a row as added, once, when the store wrote the person and its answer was lost, for a row with a code and one without', async () => {
    let lose = false;
    const t = await staffTenant(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        async putRecord(key, data, ifTag) {
          const saved = await client.putRecord(key, data, ifTag);
          if (lose && key.endsWith('.employees.list')) {
            throw new CStorageError(null, 'c-storage did not answer a put');
          }
          return saved;
        },
      }),
    });
    lose = true;

    const results = await imported(t, [row({ code: 'NV-1' }), row()]);
    lose = false;

    expect(results.map((result) => result.kind)).toEqual(['added', 'added']);
    expect(await codes(t.rootCall)).toEqual(['EMP-0001', 'NV-1']);
  });

  it('keeps the call’s own refused entry when a fault ends it, with no person stored', async () => {
    const recorded = recordingActivity();
    const { entries } = recorded;
    const t = await staffTenant(cs, { activity: recorded.client });
    await t.client.putRecord(t.keys.employees, { records: 'not a list' });

    const reply = await t.rootCall.send('POST', IMPORT_ROUTE, { rows: [row()] });

    expect(reply.statusCode).toBe(500);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ memo: { outcome: 'refused' } });
  });
});
