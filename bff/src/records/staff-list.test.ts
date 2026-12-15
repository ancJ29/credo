import { type Employee, newestOf, PERSON_KIND, recordKeys, type StoredUser } from '@credo/shared';
import { demoId } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../../tests/memory-storage';
import { HttpError } from '../errors';
import { newId } from '../ids';
import { tenantStorage } from './records';
import {
  changePerson,
  deletePerson,
  docOf,
  mustFindPerson,
  peopleInUnits,
  readEmployee,
  readStaff,
  STAFF_LIST,
  staffPeople,
} from './staff-list';
import { change, versionOfList } from './whole';

const person = (n: number, over: Partial<Employee> = {}): Employee => ({
  id: demoId(n),
  code: `EMP-${n}`,
  name: `Person ${n}`,
  department: null,
  position: null,
  permissions: {},
  archived: false,
  extra: {},
  // every write stamps the form the person is stored in
  schemaVersion: newestOf(PERSON_KIND),
  ...over,
});
const signIn = (employeeId: string | null, over: Partial<StoredUser> = {}): StoredUser => ({
  passwordHash: 'hash',
  root: false,
  employeeId,
  passwordAt: 0,
  generation: '',
  ...over,
});

/** A company of these people, its records in memory. */
async function company(...people: Employee[]) {
  const { storage: store } = memoryStorage();
  const id = newId();
  const storage = tenantStorage(store, id);
  const asking = { storage, log: { info: () => undefined } };
  await change(asking, STAFF_LIST, () => ({ put: people, answer: null }));
  const keys = recordKeys.tenant(id);
  const version = async (one: string) => (await mustFindPerson(storage, one)).v;
  return { storage, asking, keys, version };
}

describe('the staff’s list', () => {
  it('is read whole with the deleted, a deleted person found by no one who acts on them, and a list that does not parse is a fault', async () => {
    const [here, gone] = [person(1), person(2, { archived: true, extra: { isDeleted: true } })];
    const { storage, keys } = await company(here, gone);
    expect((await readStaff(storage)).map(({ record }) => record)).toEqual([here, gone]);
    expect(await readEmployee(storage, gone.id)).toEqual(gone);
    expect(await readEmployee(storage, newId())).toBeNull();
    expect((await mustFindPerson(storage, here.id)).record).toEqual(here);
    for (const id of [gone.id, newId()]) {
      await expect(mustFindPerson(storage, id)).rejects.toMatchObject({ status: 404 });
    }
    await storage.putRecord(keys.employees, { records: [{ v: 'x', record: { nonsense: true } }] });
    await expect(readStaff(storage)).rejects.toThrow('the staff record does not parse');
  });

  it('counts the working people by their department’s and their position’s id, never one who left or is deleted', async () => {
    const unit = (id: string) => ({ id, name: 'Unit' });
    const [d1, d2, p1] = [newId(), newId(), newId()];
    const { storage } = await company(
      person(1, { department: unit(d1), position: unit(p1) }),
      person(2, { department: unit(d1) }),
      person(3, { department: unit(d2), position: unit(p1), archived: true }),
      person(4, { department: unit(d1), archived: true, extra: { isDeleted: true } }),
      person(5),
    );
    expect(await peopleInUnits(storage)).toEqual({
      departments: { [d1]: 2 },
      positions: { [p1]: 1 },
    });
  });
});

describe('the people as the app is sent them', () => {
  it('are everyone but the deleted, whole, each ready only when a sign-in with a password names them back', async () => {
    const personal = { idCard: '001099012345', address: 'Số 1' };
    const { storage, keys } = await company(
      person(1, { personal }),
      person(2),
      person(3),
      person(4, { archived: true }),
      person(5),
      person(6, { extra: { isDeleted: true } }),
    );
    await storage.putRecord(keys.user(demoId(1)), signIn(demoId(1)));
    await storage.putRecord(keys.user(demoId(2)), signIn(demoId(2), { passwordHash: null }));
    // a record under this person's key that names another is none; so is one that does not read
    await storage.putRecord(keys.user(demoId(3)), signIn(demoId(1)));
    await storage.putRecord(keys.user(demoId(4)), signIn(demoId(4)));
    await storage.putRecord(keys.user(demoId(5)), { not: 'a sign-in' });
    // one of the older form, kept under a code, is nobody's
    await storage.putRecord(keys.user('emp-1'), signIn(demoId(1)));
    const people = await staffPeople(storage, await versionOfList(storage, STAFF_LIST));
    expect(people.map((one) => [one.employee.code, one.signIn.ready])).toEqual([
      ['EMP-1', true],
      ['EMP-2', false],
      ['EMP-3', false],
      ['EMP-4', true],
      ['EMP-5', false],
    ]);
    expect(people[0].employee.personal).toEqual(personal);
    expect(people.some(({ employee }) => 'owner' in employee)).toBe(false);
    // one person is said as the list says them
    for (const one of people) {
      expect(await docOf(storage, await mustFindPerson(storage, one.employee.id))).toEqual(one);
    }
  });

  it('says who the owner is, who signs in by the root’s record and not by her person’s own', async () => {
    const { storage, keys } = await company(person(1), person(2));
    await storage.putRecord(keys.user('root'), signIn(demoId(1), { root: true }));
    await storage.putRecord(keys.user(demoId(1)), signIn(demoId(1), { passwordHash: null }));
    const people = await staffPeople(storage, await versionOfList(storage, STAFF_LIST));
    expect(people.map(({ employee, signIn: how }) => [employee.owner, how.ready])).toEqual([
      [true, true],
      [undefined, false],
    ]);
    expect(await docOf(storage, await mustFindPerson(storage, demoId(1)))).toEqual(people[0]);
  });
});

describe('a person changed', () => {
  it('is written over the version read; one saved since is refused with them as the app is sent them, and one deleted as gone', async () => {
    const { storage, asking, version } = await company(person(1), person(2));
    const [before, other] = [await version(demoId(1)), await version(demoId(2))];
    const renamed = await changePerson(asking, demoId(1), before, (found) => ({
      ...found,
      name: 'A',
    }));
    expect(renamed.was).toEqual(person(1));
    expect(renamed.now.record).toEqual(person(1, { name: 'A' }));
    expect(renamed.copy.after).toBe(await versionOfList(storage, STAFF_LIST));
    // another person's save is no conflict
    expect(await version(demoId(2))).toBe(other);
    // the same save again is a success that writes nothing; another is the first's 409
    const again = await changePerson(asking, demoId(1), before, (found) => ({
      ...found,
      name: 'A',
    }));
    expect(again.now.record).toBe(again.was);
    expect(again.copy.after).toBe(renamed.copy.after);
    const refused = await changePerson(asking, demoId(1), before, (found) => ({
      ...found,
      name: 'B',
    })).catch((error: unknown) => error as HttpError);
    expect(refused).toMatchObject({
      status: 409,
      extra: { current: await docOf(storage, renamed.now) },
    });

    const deleted = await deletePerson(asking, demoId(1), renamed.now.v);
    expect(deleted.now.record).toEqual(
      person(1, { name: 'A', archived: true, extra: { isDeleted: true } }),
    );
    await expect(deletePerson(asking, demoId(1), deleted.now.v)).rejects.toMatchObject({
      status: 404,
      extra: { details: 'deleted' },
    });
  });

  it('judges a code over the whole list once the version has held: another person’s, a locked one’s and `ROOT` are refused with no person in the answer; one’s own, a free one and a deleted person’s are not', async () => {
    const { asking, version } = await company(
      person(1),
      person(2, { archived: true }),
      person(3, { extra: { isDeleted: true }, archived: true }),
    );
    const to = (code: string, id = demoId(1), seen?: string) =>
      version(id).then((current) =>
        changePerson(asking, id, seen ?? current, (found) => ({ ...found, code })),
      );

    for (const code of ['EMP-2', 'ROOT']) {
      const refused = await to(code).catch((error: unknown) => error as HttpError);
      expect(refused, code).toMatchObject({ status: 409, message: 'That code is taken' });
      expect((refused as HttpError).extra).toEqual({ details: 'code-taken' });
    }
    // a version that moved is today's conflict, with the person, whatever the code
    const stale = await to('EMP-2', demoId(1), 'old').catch((error: unknown) => error as HttpError);
    expect(stale).toMatchObject({ status: 409, extra: { current: expect.anything() as object } });
    expect((await to('EMP-1')).now.record.code).toBe('EMP-1');
    // a deleted person's code is free to give
    expect((await to('EMP-3')).now.record.code).toBe('EMP-3');
    expect((await to('NV-9')).now.record.code).toBe('NV-9');
  });

  it('counts the code a change frees as given, in the write that frees it, and leaves the numbers of one refused', async () => {
    const numbering = { prefix: 'EMP-', digits: 4 };
    const { storage, asking, keys, version } = await company(person(7));
    const given = async () =>
      ((await storage.getRecord(keys.employees))?.data as { numbering?: object }).numbering;
    const next = (found: Employee) => ({ ...found, code: 'NV-1' });
    await changePerson(asking, demoId(7), await version(demoId(7)), next, numbering);
    expect(await given()).toEqual({ 'EMP-': 7 });
    // pressed again, it writes nothing
    const same = await changePerson(asking, demoId(7), newId(), next, numbering);
    expect(same.now.record).toBe(same.was);
  });

  it('gives a person not named yet the new code as their name, and a named one keeps theirs', async () => {
    const { asking, version } = await company(
      person(1, { name: 'EMP-1' }),
      person(2, { name: 'Lê Minh' }),
    );
    const to = async (id: string, code: string) =>
      changePerson(asking, id, await version(id), (found) => ({ ...found, code }));
    expect((await to(demoId(1), 'NV-1')).now.record).toMatchObject({ code: 'NV-1', name: 'NV-1' });
    expect((await to(demoId(2), 'NV-2')).now.record).toMatchObject({
      code: 'NV-2',
      name: 'Lê Minh',
    });
  });
});
