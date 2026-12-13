import { type Employee, recordKeys, type StoredUser } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../../tests/memory-storage';
import { newId } from '../ids';
import { type RecordStore, tenantStorage } from './records';
import { ADD_MAX_MS, claimEmail, claimSignIn, namesPerson } from './sign-ins';
import { STAFF_LIST } from './staff-list';
import { change } from './whole';

const NOW = 1_000_000;
const now = () => NOW;

function company() {
  const { storage: store } = memoryStorage();
  const id = newId();
  const at: { put?: () => Promise<unknown> } = {};
  const through: RecordStore = {
    ...store,
    putRecord: async (...put) => {
      const answer = await store.putRecord(...put);
      await at.put?.();
      return answer;
    },
  };
  const storage = tenantStorage(through, id);
  const write = (person: Partial<Employee>) =>
    change(
      { storage: tenantStorage(store, id), log: { info: () => undefined } },
      STAFF_LIST,
      () => ({
        put: [
          {
            id: newId(),
            code: 'EMP-1',
            name: 'A',
            department: null,
            position: null,
            permissions: {},
            archived: false,
            extra: {},
            ...person,
          },
        ],
        answer: null,
      }),
    );
  return { store, storage, at, write, keys: recordKeys.tenant(id) };
}
const record = (employeeId: string | null, over: Partial<StoredUser> = {}): StoredUser => ({
  passwordHash: null,
  root: false,
  employeeId,
  passwordAt: NOW,
  generation: 'g',
  ...over,
});

describe('the claim of a sign-in name', () => {
  it('writes the record where none stands, and answers its tag', async () => {
    const { store, storage, keys } = company();
    const mine = record(newId());
    const claim = await claimSignIn(storage, 'emp-1', mine, now);
    expect(await store.getRecord(keys.user('emp-1'))).toEqual({
      data: mine,
      tag: (claim as { tag: string }).tag,
    });
  });

  it('is taken where the person it names holds the code, and where the record is the root’s or does not read', async () => {
    const { store, storage, keys, write } = company();
    const id = newId();
    await write({ id, code: 'EMP-1' });
    const old = { passwordAt: 0 };
    for (const standing of [
      record(id, old),
      record(null, { ...old, root: true }),
      { not: 'a sign-in' },
    ]) {
      await store.putRecord(keys.user('emp-1'), standing);
      expect(await claimSignIn(storage, 'emp-1', record(newId()), now)).toBe('taken');
      expect((await store.getRecord(keys.user('emp-1')))?.data).toEqual(standing);
    }
    expect(namesPerson('emp-1', { code: 'EMP-1' } as Employee)).toBe(true);
    expect(namesPerson('emp-2', { code: 'EMP-1' } as Employee)).toBe(false);
  });

  it('is busy while the claim of a person not written may be a running add’s, and takes it over once it is older', async () => {
    const { store, storage, keys } = company();
    const key = keys.user('emp-1');
    await store.putRecord(key, record(newId(), { passwordAt: NOW - ADD_MAX_MS }));
    expect(await claimSignIn(storage, 'emp-1', record(newId()), now)).toBe('busy');
    await store.putRecord(key, record(newId(), { passwordAt: NOW - ADD_MAX_MS - 1 }));
    await claimSignIn(storage, 'emp-1', record(null, { passwordAt: 0 }), now);
    const mine = record(newId());
    expect(await claimSignIn(storage, 'emp-1', mine, now)).toMatchObject({
      tag: (await store.getRecord(key))?.tag,
    });
    expect((await store.getRecord(key))?.data).toEqual(mine);
  });

  it('tries again where the record standing goes, and is busy once it moved at every try', async () => {
    const { store, storage, keys, at } = company();
    const key = keys.user('emp-1');
    await store.putRecord(key, record(newId(), { passwordAt: 0 }));
    at.put = () => ((at.put = undefined), store.removeRecord(key));
    expect(await claimSignIn(storage, 'emp-1', record(newId()), now)).toHaveProperty('tag');

    // another failed add's claim comes and goes between each read and each write
    const { store: other, id } = { store: memoryStorage().storage, id: newId() };
    let tries = 0;
    const moving = tenantStorage(
      { ...other, putRecord: () => ((tries += 1), Promise.resolve('moved' as const)) },
      id,
    );
    await other.putRecord(recordKeys.tenant(id).user('emp-1'), record(newId(), { passwordAt: 0 }));
    expect(await claimSignIn(moving, 'emp-1', record(newId()), now)).toBe('busy');
    expect(tries).toBe(6);
  });
});

describe('the claim of an email', () => {
  it('is taken while its person holds it, busy while a set may be running, and taken over after that', async () => {
    const { store, storage, keys, write } = company();
    const [holder, other] = [newId(), newId()];
    const email = 'a@b.vn';
    const key = keys.signInEmail(email);
    expect(await claimEmail(storage, email, holder, now)).toHaveProperty('tag');
    expect((await store.getRecord(key))?.data).toEqual({ employeeId: holder, at: NOW });
    expect(await claimEmail(storage, email, other, now)).toBe('busy');
    expect(await claimEmail(storage, email, other, () => NOW + ADD_MAX_MS + 1)).toHaveProperty(
      'tag',
    );
    await write({ id: other, email });
    expect(await claimEmail(storage, email, holder, () => NOW * 2)).toBe('taken');
    await store.putRecord(key, { not: 'an email' });
    await expect(claimEmail(storage, email, holder, now)).rejects.toThrow(
      'an email record does not',
    );
  });
});
