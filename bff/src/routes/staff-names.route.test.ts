import {
  nameStaffReplySchema,
  STAFF_NAMES_MAX,
  STAFF_NAMES_ROUTE,
  type Employee,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { recordingActivity } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { personCalls, staffTenant } from '../../tests/staff';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Tenant = Awaited<ReturnType<typeof staffTenant>>;

/** A company with the root and people added with their code as their name, as a setup makes them. */
async function unnamed(codes: string[]) {
  const recorded = recordingActivity();
  const t = await staffTenant(cs, { activity: recorded.client });
  const people: { id: string; version: string }[] = [];
  for (const code of codes) {
    const { employee } = await personCalls.added(t.rootCall, { code, name: code });
    people.push({ id: employee.employee.id, version: employee.version });
  }
  recorded.entries.length = 0;
  return { t, people, entries: recorded.entries };
}

const name = (t: Tenant, names: { id: string; name: string }[], call = t.rootCall) =>
  call.send('PUT', STAFF_NAMES_ROUTE, { names });

const answer = (reply: { statusCode: number; json: () => unknown }) => {
  expect(reply.statusCode).toBe(200);
  return nameStaffReplySchema.parse(reply.json());
};

const nameOf = async (t: Tenant, id: string) =>
  (await personCalls.doc(t.rootCall, id)).employee.name;

describe('Naming many people in one call', () => {
  it('names each person who has none, in one write, and enters one line a person with the person before and after', async () => {
    const { t, people, entries } = await unnamed(['USR-0005', 'USR-0006', 'USR-0007']);

    const reply = await name(t, [
      { id: people[0].id, name: ' Lê Minh ' },
      { id: people[1].id, name: 'Tạ Phúc' },
    ]);

    expect(answer(reply)).toEqual({ named: 2, skipped: 0 });
    expect(await nameOf(t, people[0].id)).toBe('Lê Minh');
    expect(await nameOf(t, people[1].id)).toBe('Tạ Phúc');
    expect(await nameOf(t, people[2].id)).toBe('USR-0007');
    expect(entries.map((entry) => [entry.action, entry.targetId, entry.memo.outcome])).toEqual([
      ['employee.save', people[0].id, 'saved'],
      ['employee.save', people[1].id, 'saved'],
    ]);
    expect(entries[0].memo).toMatchObject({
      before: { code: 'USR-0005', name: 'USR-0005' },
      after: { code: 'USR-0005', name: 'Lê Minh' },
    });
  });

  it('is the second device’s "1 skipped" when another device named the person first, whose name stays', async () => {
    const { t, people, entries } = await unnamed(['USR-0005', 'USR-0006']);
    answer(await name(t, [{ id: people[0].id, name: 'Lê Minh' }]));
    entries.length = 0;

    const second = await name(t, [
      { id: people[0].id, name: 'Tạ Phúc' },
      { id: people[1].id, name: 'Ngô Lan' },
    ]);

    expect(answer(second)).toEqual({ named: 1, skipped: 1 });
    expect(await nameOf(t, people[0].id)).toBe('Lê Minh');
    expect(await nameOf(t, people[1].id)).toBe('Ngô Lan');
    expect(entries.map((entry) => entry.targetId)).toEqual([people[1].id]);
  });

  it('counts all as named when the same call is pressed again after its answer was lost, and enters nothing the second time', async () => {
    const { t, people, entries } = await unnamed(['USR-0005', 'USR-0006']);
    const names = [
      { id: people[0].id, name: 'Lê Minh' },
      { id: people[1].id, name: 'Tạ Phúc' },
    ];
    answer(await name(t, names));
    entries.length = 0;

    expect(answer(await name(t, names))).toEqual({ named: 2, skipped: 0 });
    expect(entries).toEqual([]);
  });

  it('lands the name on a person whose code changed meanwhile, the name having gone with the code', async () => {
    const { t, people } = await unnamed(['USR-0005']);
    const [{ id, version }] = people;

    const recoded = await personCalls.recode(t.rootCall, id, version, 'NV-001');
    expect(recoded.statusCode).toBe(200);
    expect(await nameOf(t, id)).toBe('NV-001');

    expect(answer(await name(t, [{ id, name: 'Lê Minh' }]))).toEqual({ named: 1, skipped: 0 });
    const { employee } = await personCalls.doc(t.rootCall, id);
    expect([employee.code, employee.name]).toEqual(['NV-001', 'Lê Minh']);
  });

  it('skips a person deleted meanwhile and an id the list does not hold, and writes nothing for them', async () => {
    const { t, people, entries } = await unnamed(['USR-0005', 'USR-0006']);
    const deleted = await t.rootCall.send('POST', `/api/employees/${people[0].id}/delete`, {
      version: people[0].version,
    });
    expect(deleted.statusCode).toBe(200);
    entries.length = 0;

    const reply = await name(t, [
      { id: people[0].id, name: 'Lê Minh' },
      { id: newId(), name: 'Nobody' },
      { id: people[1].id, name: 'Tạ Phúc' },
    ]);

    expect(answer(reply)).toEqual({ named: 1, skipped: 2 });
    expect(entries.map((entry) => entry.targetId)).toEqual([people[1].id]);
  });

  it('writes nothing and enters nothing when every person is skipped', async () => {
    const { t, people, entries } = await unnamed(['USR-0005']);
    answer(await name(t, [{ id: people[0].id, name: 'Lê Minh' }]));
    entries.length = 0;

    expect(answer(await name(t, [{ id: people[0].id, name: 'Tạ Phúc' }]))).toEqual({
      named: 0,
      skipped: 1,
    });
    expect(entries).toEqual([]);
  });
});

describe('Who may name, and what is refused', () => {
  it('lets whoever may edit a person name, refuses one who may only view, and one not signed in', async () => {
    const { t, people } = await unnamed(['USR-0005']);
    const editor = await t.staff('EDITOR', {
      own: { 'staff.canView': true, 'staff.canEdit': true },
    });
    const viewer = await t.staff('VIEWER', { own: { 'staff.canView': true } });
    const names = [{ id: people[0].id, name: 'Lê Minh' }];

    expect((await name(t, names, viewer.call)).statusCode).toBe(403);
    const unknown = await t.app.inject({
      method: 'PUT',
      url: STAFF_NAMES_ROUTE,
      payload: { names },
      headers: { 'x-client': 'acme-co' },
    });
    expect(unknown.statusCode).toBe(401);
    expect(await nameOf(t, people[0].id)).toBe('USR-0005');

    expect(answer(await name(t, names, editor.call))).toEqual({ named: 1, skipped: 0 });
    const named: Employee = (await personCalls.doc(t.rootCall, people[0].id)).employee;
    expect(named.name).toBe('Lê Minh');
  });

  it('refuses a call with no name, an empty name, one person twice, or more than the limit, 400, and names nobody', async () => {
    const { t, people } = await unnamed(['USR-0005']);
    const { id } = people[0];
    const many = Array.from({ length: STAFF_NAMES_MAX + 1 }, () => ({ id: newId(), name: 'A' }));

    for (const names of [
      [],
      [{ id, name: '   ' }],
      [
        { id, name: 'A' },
        { id, name: 'B' },
      ],
      many,
    ]) {
      expect((await name(t, names)).statusCode).toBe(400);
    }
    expect(await nameOf(t, id)).toBe('USR-0005');
  });
});
