import { type CStorageClient, CStorageError, recordKeys, type StoredUser } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { tenantStorage } from './records';
import {
  deleteEmployee,
  peopleInUnits,
  readEmployee,
  readEveryEmployee,
  readLiveEmployee,
  readLiveEmployees,
  readSetup,
  setSignInPassword,
} from './staff-records';
import { readSignInMethods, writeSignInMethods } from './sign-in-methods';

// The bound as the test's own number, deliberately not the shared `TRIES`: a test that reads the
// constant it guards follows it to any value and cannot go red when it changes.
const TRIES = 3;
const TENANT = '3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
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
      return Promise.resolve('saved' as const);
    },
  } as unknown as CStorageClient;
  return { state, storage };
}

describe('The write that gives a sign-in record a password and ends its sessions', () => {
  it('writes the hash over the tag it read, with the time and a fresh generation, and nothing else changed', async () => {
    const { state, storage } = store(ROOT);

    const result = await setSignInPassword(
      storage,
      TENANT,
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
      employeeId: '9b1c0a52-7d3e-4f6a-8b2d-1c3e5a7b9d0f',
    });
    const gone = store(null);

    expect(
      await setSignInPassword(
        person.storage,
        TENANT,
        'root',
        (u) => u.root,
        'h',
        () => 1,
      ),
    ).toBe('not owned');
    expect(
      await setSignInPassword(
        gone.storage,
        TENANT,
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
        TENANT,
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
        TENANT,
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
        return Promise.resolve('saved' as const);
      },
    } as unknown as CStorageClient;
    return { storage, writes };
  }

  it('reads a record with its tag, none as null, and writes it over the tag given', async () => {
    const { storage, writes } = records({ [keys.signInMethods]: METHODS });
    expect(await readSignInMethods(storage, TENANT)).toEqual({
      methods: METHODS,
      tag: `t-${keys.signInMethods}`,
    });
    expect(await readSignInMethods(records({}).storage, TENANT)).toBeNull();
    expect(await writeSignInMethods(storage, TENANT, METHODS, 'old')).toBe('saved');
    expect(writes).toEqual([{ key: keys.signInMethods, data: METHODS, tag: 'old' }]);
  });

  it('is a fault when the record does not parse', async () => {
    const { storage } = records({ [keys.signInMethods]: { code: 'yes' } });
    await expect(readSignInMethods(storage, TENANT)).rejects.toThrow(
      'the sign-in methods do not parse',
    );
  });

  it('serves the setup with the methods over its email, QR and passkey, and answers the four and their tag', async () => {
    const stored = {
      departments: [],
      positions: [],
      fields: { personalPhone: true, avatar: false, email: false, qr: false, passkey: true },
      extra: {},
      catalogue: 2,
    };
    const read = await readSetup(
      records({ [keys.staffSetup]: stored, [keys.signInMethods]: METHODS }).storage,
      TENANT,
    );
    expect(read.methods).toEqual(METHODS);
    expect(read.methodsVersion).toBe(`t-${keys.signInMethods}`);
    expect(read.setup.fields).toMatchObject({
      personalPhone: true,
      email: true,
      qr: true,
      passkey: false,
    });
    expect(read.stored.fields).toMatchObject({ email: false, qr: false, passkey: true });
  });

  it('reads a company with no record as its stored setup, code on, and no tag', async () => {
    const stored = {
      departments: [],
      positions: [],
      fields: { personalPhone: false, avatar: false, email: false, qr: true, passkey: false },
      extra: {},
      catalogue: 2,
    };
    const read = await readSetup(records({ [keys.staffSetup]: stored }).storage, TENANT);
    expect(read.methods).toEqual({ code: true, email: false, qr: true, passkey: false });
    expect(read.methodsVersion).toBeNull();
    expect(read.setup).toEqual(read.stored);
  });
});

describe('The staff reads that leave a deleted person out', () => {
  const person = (n: number, extra: Record<string, unknown> = {}) => ({
    id: `7f0c9a52-5b2e-4a39-9d5f-0c6a8e1b2d3${n}`,
    code: `EMP-${n}`,
    name: `Person ${n}`,
    department: null,
    position: null,
    permissions: {},
    archived: false,
    extra,
    catalogue: 2,
  });
  const employeeKeys = recordKeys.tenant(TENANT);
  const held = { alive: person(1), gone: person(2, { isDeleted: true }) };

  function company(puts: 'saved' | 'moved' = 'saved') {
    const written: { key: string; data: unknown; tag: string | null }[] = [];
    const store = {
      getRecord: (key: string) => {
        const found = Object.entries(held).find(([, one]) => employeeKeys.employee(one.id) === key);
        return Promise.resolve(found ? { data: found[1], tag: `t-${found[1].id}` } : null);
      },
      listRecords: (prefix: string) =>
        Promise.resolve({
          records: Object.values(held)
            .filter((one) => employeeKeys.employee(one.id).startsWith(prefix))
            .map((one) => ({ key: employeeKeys.employee(one.id), data: one, tag: `t-${one.id}` })),
          next: null,
        }),
      putRecord: (key: string, data: unknown, tag: string | null) => {
        written.push({ key, data, tag });
        return Promise.resolve(puts);
      },
    } as unknown as CStorageClient;
    return { storage: tenantStorage(store, TENANT), written };
  }

  it('reads one person or the list without the deleted, and the raw list with them', async () => {
    const { storage } = company();
    expect((await readLiveEmployee(storage, TENANT, held.alive.id))?.employee.code).toBe('EMP-1');
    expect(await readLiveEmployee(storage, TENANT, held.gone.id)).toBeNull();
    expect(
      await readLiveEmployee(storage, TENANT, '7f0c9a52-5b2e-4a39-9d5f-0c6a8e1b2d39'),
    ).toBeNull();
    expect((await readLiveEmployees(storage)).map(({ employee }) => employee.code)).toEqual([
      'EMP-1',
    ]);
    expect((await readEveryEmployee(storage)).map(({ employee }) => employee.code)).toEqual([
      'EMP-1',
      'EMP-2',
    ]);
  });

  it('deletes by one write over the version: archived, flagged, the rest kept', async () => {
    const { storage, written } = company();
    const { catalogue: _mark, ...alive } = held.alive;
    const done = await deleteEmployee(storage, TENANT, alive, 'v1');
    expect(done).toMatchObject({ deleted: { archived: true, extra: { isDeleted: true } } });
    expect(written).toHaveLength(1);
    expect(written[0].tag).toBe('v1');
    expect(await deleteEmployee(company('moved').storage, TENANT, alive, 'v1')).toBe('moved');
  });
});

describe('The people in each unit', () => {
  const keys = recordKeys.tenant(TENANT);
  const unit = (id: string) => ({ id, name: 'Unit' });
  const D1 = '1a0c9a52-5b2e-4a39-9d5f-0c6a8e1b2d31';
  const D2 = '1a0c9a52-5b2e-4a39-9d5f-0c6a8e1b2d32';
  const P1 = '2a0c9a52-5b2e-4a39-9d5f-0c6a8e1b2d31';
  const person = (n: number, over: Record<string, unknown> = {}) => ({
    id: `7f0c9a52-5b2e-4a39-9d5f-0c6a8e1b2d3${n}`,
    code: `EMP-${n}`,
    name: `Person ${n}`,
    department: null,
    position: null,
    permissions: {},
    archived: false,
    extra: {},
    catalogue: 2,
    ...over,
  });

  it('counts the working people by their department’s and their position’s id, never one who left or is deleted', async () => {
    const people = [
      person(1, { department: unit(D1), position: unit(P1) }),
      person(2, { department: unit(D1) }),
      person(3, { department: unit(D2), position: unit(P1), archived: true }),
      person(4, { department: unit(D1), archived: true, extra: { isDeleted: true } }),
      person(5),
    ];
    const store = {
      listRecords: () =>
        Promise.resolve({
          records: people.map((one) => ({ key: keys.employee(one.id), data: one, tag: 't' })),
          next: null,
        }),
    } as unknown as CStorageClient;

    expect(await peopleInUnits(tenantStorage(store, TENANT))).toEqual({
      departments: { [D1]: 2 },
      positions: { [P1]: 1 },
    });
  });
});

describe('A record stored without the mark is written back upgraded at its first read', () => {
  const keys = recordKeys.tenant(TENANT);
  const ID = '7f0c9a52-5b2e-4a39-9d5f-0c6a8e1b2d31';
  const old = (n: number) => ({
    id: `7f0c9a52-5b2e-4a39-9d5f-0c6a8e1b2${String(n).padStart(3, '0')}`,
    code: `EMP-${n}`,
    name: `Person ${n}`,
    department: null,
    position: null,
    permissions: { 'orders.canEdit': true },
    archived: false,
    extra: {},
  });

  /** Records by key under a tag that changes at every write; the calls are counted, and a hook may
   * move a record under a reader, or fail a write. */
  function kept(initial: Record<string, unknown>) {
    const state = { data: { ...initial }, tags: {} as Record<string, number>, gets: 0, puts: 0 };
    const tag = (key: string) => `${key}@${state.tags[key] ?? 0}`;
    const hooks = { beforePut: (_key: string) => {}, failPut: false };
    const store = {
      getRecord: (key: string) => {
        state.gets++;
        return Promise.resolve(key in state.data ? { data: state.data[key], tag: tag(key) } : null);
      },
      listRecords: (prefix: string) =>
        Promise.resolve({
          records: Object.keys(state.data)
            .filter((key) => key.startsWith(prefix))
            .map((key) => ({ key, data: state.data[key], tag: tag(key) })),
          more: false,
        }),
      putRecord: (key: string, data: unknown, ifTag: string | null) => {
        state.puts++;
        if (hooks.failPut) return Promise.reject(new CStorageError(500, 'down'));
        hooks.beforePut(key);
        if (ifTag !== tag(key)) return Promise.resolve('moved' as const);
        state.data[key] = data;
        state.tags[key] = (state.tags[key] ?? 0) + 1;
        return Promise.resolve('saved' as const);
      },
    } as unknown as CStorageClient;
    return { state, hooks, storage: tenantStorage(store, TENANT) };
  }

  it('writes a person back upgraded and marked over the tag read, answers the record at its new tag, and a marked one is read with no write', async () => {
    const key = keys.employee(ID);
    const { state, storage } = kept({ [key]: { ...old(1), id: ID } });

    const first = await readEmployee(storage, TENANT, ID);
    expect(first?.tag).toBe(`${key}@1`);
    expect(first?.employee.permissions).toMatchObject({
      'orders.canEdit': true,
      'customers.canEdit': true,
    });
    expect(state.data[key]).toMatchObject({ catalogue: 2 });
    expect(state.puts).toBe(1);

    expect(await readEmployee(storage, TENANT, ID)).toEqual(first);
    expect(state.puts).toBe(1);
  });

  it('writes nothing for a record that is not there, a setup of a company that never saved one included', async () => {
    const { state, storage } = kept({});
    expect(await readEmployee(storage, TENANT, ID)).toBeNull();
    expect((await readSetup(storage, TENANT)).version).toBe('');
    expect(state.puts).toBe(0);
  });

  it('writes a setup back upgraded and marked, and answers its new tag', async () => {
    const { state, storage } = kept({
      [keys.staffSetup]: {
        departments: [{ id: ID, name: 'Kho', permissions: { 'orders.canEdit': true }, extra: {} }],
        positions: [],
        extra: {},
      },
    });
    const read = await readSetup(storage, TENANT);
    expect(read.version).toBe(`${keys.staffSetup}@1`);
    expect(read.stored.departments[0]?.permissions).toMatchObject({ 'customers.canEdit': true });
    expect(state.data[keys.staffSetup]).toMatchObject({ catalogue: 2 });
    expect((await readSetup(storage, TENANT)).version).toBe(read.version);
    expect(state.puts).toBe(1);
  });

  it('reads again when another call wrote it meanwhile, and answers the same record at the same version', async () => {
    const key = keys.employee(ID);
    const { state, hooks, storage } = kept({ [key]: { ...old(1), id: ID } });
    // The other call's write lands first, marked: this write finds the tag moved.
    hooks.beforePut = () => {
      hooks.beforePut = () => {};
      state.data[key] = { ...(state.data[key] as object), catalogue: 2 };
      state.tags[key] = 1;
    };
    const mine = await readEmployee(storage, TENANT, ID);
    expect(mine?.tag).toBe(`${key}@1`);
    expect(state.puts).toBe(1);
    expect(await readEmployee(storage, TENANT, ID)).toEqual(mine);
  });

  it('is a fault after three tries that moved, and a read the store cannot answer fails', async () => {
    const key = keys.employee(ID);
    const moving = kept({ [key]: { ...old(1), id: ID } });
    moving.hooks.beforePut = () => {
      moving.state.tags[key] = (moving.state.tags[key] ?? 0) + 1;
    };
    await expect(readEmployee(moving.storage, TENANT, ID)).rejects.toThrow(CStorageError);
    expect(moving.state.puts).toBe(3);

    const down = kept({ [key]: { ...old(1), id: ID } });
    down.hooks.failPut = true;
    await expect(readEmployee(down.storage, TENANT, ID)).rejects.toThrow('down');
  });

  it('writes each unmarked person of a list back once: two store calls a person, and a second read writes nothing', async () => {
    const people = Array.from({ length: 40 }, (_, n) => old(n));
    const { state, storage } = kept(
      Object.fromEntries(people.map((one) => [keys.employee(one.id), one])),
    );
    const first = await readEveryEmployee(storage);
    expect(first).toHaveLength(40);
    expect(state.puts).toBe(40);
    expect(state.gets).toBe(40);
    const second = await readEveryEmployee(storage);
    expect(second).toEqual(first);
    expect(state.puts).toBe(40);
  });
});
