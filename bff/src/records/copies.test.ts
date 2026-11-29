import { PERMISSIONS, type PermissionId, recordKeys } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { staffPeople, versionOf, type Viewer } from './copies';
import { type RecordStore, tenantStorage } from './records';

const TENANT = '3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
const keys = recordKeys.tenant(TENANT);
const PERSON = (n: number, over: object = {}) => ({
  id: `7f0c9a52-5b2e-4a39-9d5f-0c6a8e1b2d3${n}`,
  code: `EMP-${n}`,
  name: `Person ${n}`,
  department: null,
  position: null,
  permissions: {},
  archived: false,
  extra: {},
  ...over,
});
const SIGN_IN = (employeeId: string | null, passwordHash: string | null = 'hash') => ({
  passwordHash,
  root: false,
  employeeId,
  passwordAt: 0,
  generation: '',
});

/** A company's records in memory, with the tags of its two lists as the test sets them. */
function company(records: Record<string, unknown>, tags: Record<string, string> = {}) {
  const asked: string[] = [];
  const store: RecordStore = {
    getRecord: (key) => {
      asked.push(`get ${key}`);
      return Promise.resolve(key in records ? { data: records[key], tag: `tag-of-${key}` } : null);
    },
    listRecords: (prefix) => {
      asked.push(`list ${prefix}`);
      return Promise.resolve({
        records: Object.keys(records)
          .filter((key) => key.startsWith(prefix))
          .sort()
          .map((key) => ({ key, data: records[key], tag: `tag-of-${key}` })),
        more: false,
      });
    },
    listTag: (prefix) => {
      asked.push(`tag ${prefix}`);
      return Promise.resolve(tags[prefix] ?? '');
    },
    putRecord: () => Promise.resolve('saved'),
    removeRecord: () => Promise.resolve('removed'),
  };
  return { asked, storage: tenantStorage(store, TENANT) };
}

const can = (...ids: PermissionId[]) =>
  Object.fromEntries(PERMISSIONS.map((id) => [id, ids.includes(id)])) as Record<
    PermissionId,
    boolean
  >;
const VIEWER: Viewer = { root: false, permissions: can('staff.canView') };

/** A viewer who sees everything, of a company that keeps nothing: each person goes through `personFor`. */
const SEES_ALL = { setup: { departments: [], positions: [], extra: {} }, sees: true };

describe('the version of the staff copy', () => {
  const version = async (
    over: { tags?: Record<string, string>; records?: Record<string, unknown> } = {},
    viewer: Viewer = VIEWER,
    build = 'b1',
  ) => (await versionOf(company(over.records ?? {}, over.tags).storage, viewer, build)).version;

  it('is a SHA-256 hex that stands while no input moves, and reads the two lists’ tags and the setup', async () => {
    const { asked, storage } = company({});
    const first = await versionOf(storage, VIEWER, 'b1');
    expect(first.version).toMatch(/^[0-9a-f]{64}$/);
    const empty = { departments: [], positions: [], extra: {} };
    expect(first.setup).toEqual({
      setup: empty,
      version: '',
      switchesVersion: null,
      methods: { code: true, email: true, qr: false, passkey: true },
      methodsVersion: null,
      stored: empty,
    });
    expect(asked.sort()).toEqual(
      [
        `tag ${keys.employeePrefix}`,
        `tag ${keys.userPrefix}`,
        `get ${keys.staffSetup}`,
        `get ${keys.staffSwitches}`,
        `get ${keys.signInMethods}`,
      ].sort(),
    );
    expect(await version()).toBe(first.version);
  });

  it('moves with each input and with no other: either list’s tag, the setup, the switches, the sign-in methods, the root flag, a right and the build', async () => {
    const base = await version();
    const moved = [
      await version({ tags: { [keys.employeePrefix]: 'e1' } }),
      await version({ tags: { [keys.userPrefix]: 'u1' } }),
      await version({
        records: { [keys.staffSetup]: { departments: [], positions: [], extra: {} } },
      }),
      await version({ records: { [keys.staffSwitches]: { avatar: true } } }),
      await version({
        records: { [keys.signInMethods]: { code: true, email: false, qr: false, passkey: false } },
      }),
      await version({}, { ...VIEWER, root: true }),
      await version({}, { root: false, permissions: can('staff.canView', 'staff.canEdit') }),
      await version({}, VIEWER, 'b2'),
    ];
    expect(new Set([base, ...moved]).size).toBe(9);
    // two tags swapped between the lists are not the same state
    expect(
      await version({ tags: { [keys.employeePrefix]: 'x', [keys.userPrefix]: 'y' } }),
    ).not.toBe(await version({ tags: { [keys.employeePrefix]: 'y', [keys.userPrefix]: 'x' } }));
  });

  it('uses the setup the caller has just read and reads none itself', async () => {
    const { asked, storage } = company({});
    const empty = { departments: [], positions: [], extra: {} };
    const handed = {
      setup: empty,
      version: 'v1',
      switchesVersion: null,
      methods: { code: true, email: true, qr: false, passkey: true },
      methodsVersion: null,
      stored: empty,
    };
    const { version: given, setup } = await versionOf(storage, VIEWER, 'b1', handed);
    expect(setup).toBe(handed);
    expect(asked.filter((call) => call.startsWith('get'))).toEqual([]);
    expect(given).not.toBe(await version());
  });
});

describe('the people of the staff copy', () => {
  it('lists everyone in code order, those who left too, each ready only when a sign-in with a password names them back', async () => {
    const [a, b, c, d, e] = [1, 2, 3, 4, 5].map((n) => PERSON(n));
    const { asked, storage } = company({
      [keys.employee(d.id)]: { ...d, archived: true },
      [keys.employee(b.id)]: b,
      [keys.employee(a.id)]: a,
      [keys.employee(c.id)]: c,
      [keys.employee(e.id)]: e,
      [keys.user('emp-1')]: SIGN_IN(a.id),
      [keys.user('emp-2')]: SIGN_IN(b.id, null),
      [keys.user('emp-3')]: SIGN_IN(a.id),
      [keys.user('emp-4')]: SIGN_IN(d.id),
      [keys.user('emp-5')]: { not: 'a sign-in' },
    });
    const people = await staffPeople(storage, SEES_ALL);
    expect(people.map((p) => [p.employee.code, p.signIn])).toEqual([
      ['EMP-1', { name: 'EMP-1', ready: true }],
      ['EMP-2', { name: 'EMP-2', ready: false }],
      ['EMP-3', { name: 'EMP-3', ready: false }],
      ['EMP-4', { name: 'EMP-4', ready: true }],
      ['EMP-5', { name: 'EMP-5', ready: false }],
    ]);
    expect(people[3]?.employee.archived).toBe(true);
    expect(people[0]?.version).toBe(`tag-of-${keys.employee(a.id)}`);
    // two lists, however many people: no read of a sign-in one at a time
    expect(asked).toEqual([`list ${keys.employeePrefix}`, `list ${keys.userPrefix}`]);
  });

  it('is an empty list for a company with no one, and a fault for a person that does not parse', async () => {
    expect(await staffPeople(company({}).storage, SEES_ALL)).toEqual([]);
    await expect(
      staffPeople(company({ [keys.employee('x')]: { nonsense: true } }).storage, SEES_ALL),
    ).rejects.toThrow('employee record does not parse');
  });
});
