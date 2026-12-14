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
import { readSetup, readStaffSwitches, setSignInPassword } from './staff-records';
import { readSignInMethods, writeSignInMethods } from './sign-in-methods';

// The bound as the test's own number, deliberately not the shared `TRIES`: a test that reads the
// constant it guards follows it to any value and cannot go red when it changes.
const TRIES = 3;
const TENANT = newId();
const KEY = recordKeys.tenant(TENANT).user('root');
const ROOT: StoredUser = {
  passwordHash: 'scrypt$old',
  root: true,
  employeeId: null,
  passwordAt: 1,
  generation: 'before',
};

/** One sign-in record under a tag that changes at every write; `moves` writes are refused as
 * moved first, the way a claim's takeover moves a record under a reader. */
function store(record: StoredUser | null, moves = 0) {
  const state = { record, tag: 't0', reads: 0, writes: [] as StoredUser[], refused: moves };
  const storage = {
    getRecord: (key: string) => {
      expect(key).toBe(KEY);
      state.reads++;
      return Promise.resolve(state.record ? { data: state.record, tag: state.tag } : null);
    },
    putRecord: (key: string, data: StoredUser, tag: string) => {
      expect(key).toBe(KEY);
      expect(tag).toBe(state.tag);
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

describe('The write that gives a sign-in record a password and ends its sessions', () => {
  it('writes the hash over the tag it read, with the time and a fresh generation, and nothing else changed', async () => {
    const { state, storage } = store(ROOT);

    const result = await setSignInPassword(
      storage,
      'root',
      (u) => u.root,
      'scrypt$new',
      () => 99,
    );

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

  it('writes nothing for a record the caller does not own, or none', async () => {
    const person = store({
      ...ROOT,
      root: false,
      employeeId: newId(),
    });
    const gone = store(null);

    expect(
      await setSignInPassword(
        person.storage,
        'root',
        (u) => u.root,
        'h',
        () => 1,
      ),
    ).toBe('not owned');
    expect(
      await setSignInPassword(
        gone.storage,
        'root',
        (u) => u.root,
        'h',
        () => 1,
      ),
    ).toBe('not owned');
    expect(person.state.writes).toEqual([]);
    expect(gone.state.writes).toEqual([]);
  });

  it('reads again after a moved tag and writes over the new one, up to three tries', async () => {
    const twice = store(ROOT, TRIES - 1);
    const never = store(ROOT, TRIES);

    expect(
      await setSignInPassword(
        twice.storage,
        'root',
        (u) => u.root,
        'h',
        () => 1,
      ),
    ).toBe('set');
    expect(twice.state.reads).toBe(TRIES);
    await expect(
      setSignInPassword(
        never.storage,
        'root',
        (u) => u.root,
        'h',
        () => 1,
      ),
    ).rejects.toThrow(CStorageError);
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

  it('reads the record with its tag, and writes it over the tag given', async () => {
    const { storage, writes } = records({ [keys.signInMethods]: METHODS });
    expect(await readSignInMethods(storage)).toEqual({
      methods: METHODS,
      tag: `t-${keys.signInMethods}`,
    });
    expect(await writeSignInMethods(storage, METHODS, 'old')).toEqual({ tag: 'new' });
    expect(writes).toEqual([{ key: keys.signInMethods, data: METHODS, tag: 'old' }]);
  });

  it('is a fault when the record does not parse, or a company has none', async () => {
    for (const held of [{ [keys.signInMethods]: { code: 'yes' } }, {}]) {
      await expect(readSignInMethods(records(held).storage)).rejects.toThrow(
        'the sign-in methods do not parse',
      );
    }
  });

  it('serves the setup with the operator’s switches and methods over it, and keeps none of them in the stored one', async () => {
    const stored = { departments: [], positions: [], extra: {} };
    const switches = { ...NO_SWITCHES, personalPhone: true };
    const read = await readSetup(
      records({
        [keys.staffSetup]: stored,
        [keys.staffSwitches]: switches,
        [keys.signInMethods]: METHODS,
      }).storage,
    );
    expect(read).toEqual({
      setup: { ...stored, fields: { ...switches, email: true, qr: true, passkey: false } },
      version: `t-${keys.staffSetup}`,
      stored,
    });
  });

  it('a setup stored with the operator’s switches in it reads, and the operator’s own record wins', async () => {
    const stored = { departments: [], positions: [], fields: { photo: true }, extra: {} };
    const held = {
      [keys.staffSetup]: stored,
      [keys.staffSwitches]: NO_SWITCHES,
      [keys.signInMethods]: METHODS,
    };
    const read = await readSetup(records(held).storage);
    expect(read.stored).toEqual(stored);
    expect(read.setup.fields).toEqual({ ...NO_SWITCHES, email: true, qr: true, passkey: false });
  });

  it('keeps a field the code does not know and reads a value over today’s limit, in each of the five settings records; one missing or of another type still does not read', async () => {
    const base = {
      [keys.staffSetup]: { departments: [], positions: [], extra: {}, later: 1 },
      [keys.staffSwitches]: { ...NO_SWITCHES, later: 2 },
      [keys.signInMethods]: { ...METHODS, later: 3 },
    };
    const read = await readSetup(records(base).storage);
    expect(read.stored).toMatchObject({ later: 1 });
    expect(await readStaffSwitches(records(base).storage)).toMatchObject({
      switches: { later: 2 },
    });
    expect(await readSignInMethods(records(base).storage)).toMatchObject({
      methods: { later: 3 },
    });
    const broken = { ...base, [keys.signInMethods]: { ...METHODS, email: 'yes' } };
    await expect(readSetup(records(broken).storage)).rejects.toThrow('the sign-in methods');
  });
});
