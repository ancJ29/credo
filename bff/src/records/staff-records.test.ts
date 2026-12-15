import {
  type CStorageClient,
  CStorageError,
  NO_SWITCHES,
  recordKeys,
  type StoredUser,
} from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { newId } from '../ids';
import { tenantStorage } from './records';
import {
  endSessions,
  readPersonSignIn,
  readRootSignIn,
  readSetup,
  readSignIn,
  readStaffSwitches,
  setPersonPassword,
  setRootPassword,
  signInOf,
  startGeneration,
} from './staff-records';
import { readSignInMethods, writeSignInMethods } from './sign-in-methods';

// The bound as the test's own number, deliberately not the shared `TRIES`: a test that reads the
// constant it guards follows it to any value and cannot go red when it changes.
const TRIES = 3;
const TENANT = newId();
const PERSON = newId();
const KEY = recordKeys.tenant(TENANT).user('root');
const PERSON_KEY = recordKeys.tenant(TENANT).user(PERSON);
const ROOT: StoredUser = {
  passwordHash: 'scrypt$old',
  root: true,
  employeeId: null,
  passwordAt: 1,
  generation: 'before',
};
const HERS: StoredUser = { ...ROOT, root: false, employeeId: PERSON };

/** One sign-in record under a tag that changes at every write, at `key`; `moves` writes are refused as
 * moved first, the way another writer moves a record under a reader. A record that is none has no tag. */
function store(record: StoredUser | null, moves = 0, key = KEY) {
  const state = { record, tag: 't0', reads: 0, writes: [] as StoredUser[], refused: moves };
  const storage = {
    getRecord: (asked: string) => {
      expect(asked).toBe(key);
      state.reads++;
      return Promise.resolve(state.record ? { data: state.record, tag: state.tag } : null);
    },
    putRecord: (asked: string, data: StoredUser, tag: string | null) => {
      expect(asked).toBe(key);
      expect(tag).toBe(state.record ? state.tag : null);
      if (state.refused > 0) {
        state.refused--;
        state.tag = `moved${state.refused}`;
        return Promise.resolve('moved' as const);
      }
      state.writes.push(data);
      state.record = data;
      state.tag = `t${state.writes.length}`;
      return Promise.resolve({ tag: state.tag });
    },
  } as unknown as CStorageClient;
  return { state, storage: tenantStorage(storage, TENANT) };
}

describe('A sign-in record counts only where it names its own key’s owner', () => {
  it('is the root’s only if it is a root’s, and a person’s only if it names that person and is no root’s', () => {
    expect(signInOf('root', ROOT)).toBe(ROOT);
    expect(signInOf('root', HERS)).toBeNull();
    expect(signInOf(PERSON, HERS)).toBe(HERS);
    expect(signInOf(PERSON, { ...HERS, employeeId: newId() })).toBeNull();
    // the owner's root record names her person, yet is not a person's record
    expect(signInOf(PERSON, { ...ROOT, employeeId: PERSON })).toBeNull();
    // one of the older form, kept under a code, names nobody's key
    expect(signInOf('emp-0001', HERS)).toBeNull();
  });

  it('reads the root’s record, and none where it is gone or is not a root’s', async () => {
    expect((await readRootSignIn(store(ROOT).storage))?.user).toEqual(ROOT);
    expect(await readRootSignIn(store(null).storage)).toBeNull();
    expect(await readRootSignIn(store(HERS).storage)).toBeNull();
    expect(await readRootSignIn(store({ nonsense: true } as never).storage)).toBeNull();
  });

  it('reads a person’s record by their id, and the empty one, with no tag, where none is theirs', async () => {
    const found = await readPersonSignIn(store(HERS, 0, PERSON_KEY).storage, PERSON);
    expect(found).toEqual({ user: HERS, tag: 't0' });
    const none = await readPersonSignIn(store(null, 0, PERSON_KEY).storage, PERSON);
    expect(none).toEqual({
      user: { passwordHash: null, root: false, employeeId: PERSON, passwordAt: 0, generation: '' },
      tag: null,
    });
    // another person's record at this key, or one that does not parse, is none but keeps its tag to be written over
    const other = await readPersonSignIn(
      store({ ...HERS, employeeId: newId() }, 0, PERSON_KEY).storage,
      PERSON,
    );
    expect(other).toMatchObject({ user: { passwordHash: null, employeeId: PERSON }, tag: 't0' });
    const broken = await readPersonSignIn(
      store({ nonsense: true } as never, 0, PERSON_KEY).storage,
      PERSON,
    );
    expect(broken.user.passwordHash).toBeNull();
  });

  it('reads by a name a session holds: the root’s, a person’s id, and no one’s for any other, a code of the older form', async () => {
    expect((await readSignIn(store(ROOT).storage, 'root'))?.user).toEqual(ROOT);
    expect((await readSignIn(store(HERS, 0, PERSON_KEY).storage, PERSON))?.user).toEqual(HERS);
    const never = store(HERS, 0, PERSON_KEY);
    expect(await readSignIn(never.storage, 'emp-0001')).toBeNull();
    expect(never.state.reads).toBe(0);
  });
});

describe('The write that gives a sign-in record a password and ends its sessions', () => {
  it('writes the root’s hash over the tag it read, with the time and a fresh generation, and nothing else changed', async () => {
    const { state, storage } = store(ROOT);

    const result = await setRootPassword(storage, 'scrypt$new', () => 99);

    expect(result).toBe('set');
    expect(state.writes).toEqual([
      {
        ...ROOT,
        passwordHash: 'scrypt$new',
        passwordAt: 99,
        generation: state.writes[0].generation,
      },
    ]);
    expect(state.writes[0].generation).not.toBe(ROOT.generation);
    expect(state.writes[0].generation).not.toBe('');
  });

  it('writes nothing for a root’s record that is not there or is not a root’s', async () => {
    const person = store(HERS);
    const gone = store(null);

    expect(await setRootPassword(person.storage, 'h', () => 1)).toBe('not owned');
    expect(await setRootPassword(gone.storage, 'h', () => 1)).toBe('not owned');
    expect(person.state.writes).toEqual([]);
    expect(gone.state.writes).toEqual([]);
  });

  it('gives a person with no record their first, with the hash and a generation, over no tag', async () => {
    const { state, storage } = store(null, 0, PERSON_KEY);

    await setPersonPassword(storage, PERSON, 'scrypt$first', () => 7);

    expect(state.writes).toEqual([
      {
        passwordHash: 'scrypt$first',
        root: false,
        employeeId: PERSON,
        passwordAt: 7,
        generation: state.writes[0].generation,
      },
    ]);
    expect(state.writes[0].generation).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('ends the sessions of a person and nothing else: a new generation, the hash and its time as they were', async () => {
    const { state, storage } = store(HERS, 0, PERSON_KEY);

    await endSessions(storage, PERSON);

    expect(state.writes).toEqual([{ ...HERS, generation: state.writes[0].generation }]);
    expect(state.writes[0].generation).not.toBe(HERS.generation);
    const first = await startGeneration(storage, PERSON);
    expect(first.generation).toBe(state.writes[1].generation);
  });

  it('reads again after a moved tag and writes over the new one, up to three tries', async () => {
    const twice = store(ROOT, TRIES - 1);
    const never = store(ROOT, TRIES);

    expect(await setRootPassword(twice.storage, 'h', () => 1)).toBe('set');
    expect(twice.state.reads).toBe(TRIES);
    await expect(setRootPassword(never.storage, 'h', () => 1)).rejects.toThrow(CStorageError);
    expect(never.state.writes).toEqual([]);
    expect(never.state.reads).toBe(TRIES);
  });
});

describe('The operator’s sign-in methods as the setup is read', () => {
  const METHODS = { code: false, email: true, qr: true, passkey: false };
  const keys = recordKeys.tenant(TENANT);
  /** A company's records by key, each under the tag `t-<key>`, and the writes put to it. */
  function records(held: Record<string, unknown>) {
    const writes: { key: string; data: unknown; tag: string | null }[] = [];
    const storage = {
      getRecord: (key: string) =>
        Promise.resolve(key in held ? { data: held[key], tag: `t-${key}` } : null),
      putRecord: (key: string, data: unknown, tag: string | null) => {
        writes.push({ key, data, tag });
        return Promise.resolve({ tag: 'new' });
      },
    } as unknown as CStorageClient;
    return { storage: tenantStorage(storage, TENANT), writes };
  }

  /** The settings record holding these parts, each at the version `v-<name>`. */
  const settings = (parts: Record<string, unknown>) => ({
    [keys.settings]: Object.fromEntries(
      Object.entries(parts).map(([name, record]) => [name, { v: `v-${name}`, record }]),
    ),
  });

  it('reads the part with its version, and writes it over the version given', async () => {
    const { storage, writes } = records(settings({ 'signin-methods': METHODS }));
    expect(await readSignInMethods(storage)).toEqual({
      methods: METHODS,
      version: 'v-signin-methods',
    });
    expect(await writeSignInMethods(storage, METHODS, 'old')).toBe('moved');
    expect(writes).toEqual([]);
    expect(await writeSignInMethods(storage, METHODS, 'v-signin-methods')).toEqual({
      version: expect.any(String) as string,
    });
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ key: keys.settings, tag: `t-${keys.settings}` });
  });

  it('is a fault when the part does not parse, or a company has none', async () => {
    for (const held of [settings({ 'signin-methods': { code: 'yes' } }), settings({}), {}]) {
      await expect(readSignInMethods(records(held).storage)).rejects.toThrow(
        'the sign-in methods do not parse',
      );
    }
  });

  it('serves the setup with the operator’s switches and methods over it, and keeps none of them in the stored one', async () => {
    const stored = { departments: [], positions: [], extra: {} };
    const switches = { ...NO_SWITCHES, personalPhone: true };
    const read = await readSetup(
      records(
        settings({ 'staff-setup': stored, 'staff-switches': switches, 'signin-methods': METHODS }),
      ).storage,
    );
    expect(read).toEqual({
      setup: { ...stored, fields: { ...switches, email: true, qr: true, passkey: false } },
      version: 'v-staff-setup',
      stored,
      versions: { switches: 'v-staff-switches', methods: 'v-signin-methods' },
    });
  });

  it('serves an empty setup, at no version, for a company that never saved one, and is a fault where a switch or a method is missing', async () => {
    const parts = { 'staff-switches': NO_SWITCHES, 'signin-methods': METHODS };
    const read = await readSetup(records(settings(parts)).storage);
    expect(read).toMatchObject({
      version: '',
      stored: { departments: [], positions: [], extra: {} },
    });
    await expect(
      readSetup(records(settings({ 'signin-methods': METHODS })).storage),
    ).rejects.toThrow('the staff switches do not parse');
    await expect(
      readSetup(records(settings({ 'staff-switches': NO_SWITCHES })).storage),
    ).rejects.toThrow('the sign-in methods do not parse');
    await expect(readSetup(records({}).storage)).rejects.toThrow('the staff switches do not parse');
  });

  it('the staff switches alone are a fault for a company with no settings record, or one without that part', async () => {
    await expect(readStaffSwitches(records({}).storage)).rejects.toThrow(
      'the staff switches do not parse',
    );
    await expect(
      readStaffSwitches(records(settings({ 'signin-methods': METHODS })).storage),
    ).rejects.toThrow('the staff switches do not parse');
  });

  it('a setup stored with the operator’s switches in it reads, and the operator’s own part wins', async () => {
    const stored = { departments: [], positions: [], fields: { photo: true }, extra: {} };
    const held = settings({
      'staff-setup': stored,
      'staff-switches': NO_SWITCHES,
      'signin-methods': METHODS,
    });
    const read = await readSetup(records(held).storage);
    expect(read.stored).toEqual(stored);
    expect(read.setup.fields).toEqual({ ...NO_SWITCHES, email: true, qr: true, passkey: false });
  });

  it('keeps a field the code does not know and reads a value over today’s limit, in each of the parts; one missing or of another type still does not read', async () => {
    const base = {
      'staff-setup': { departments: [], positions: [], extra: {}, later: 1 },
      'staff-switches': { ...NO_SWITCHES, later: 2 },
      'signin-methods': { ...METHODS, later: 3 },
    };
    const read = await readSetup(records(settings(base)).storage);
    expect(read.stored).toMatchObject({ later: 1 });
    expect(await readStaffSwitches(records(settings(base)).storage)).toMatchObject({
      switches: { later: 2 },
    });
    expect(await readSignInMethods(records(settings(base)).storage)).toMatchObject({
      methods: { later: 3 },
    });
    const broken = { ...base, 'signin-methods': { ...METHODS, email: 'yes' } };
    await expect(readSetup(records(settings(broken)).storage)).rejects.toThrow(
      'the sign-in methods',
    );
  });
});
