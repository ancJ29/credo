import { type Employee, recordKeys } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../../tests/memory-storage';
import { newId } from '../ids';
import { type RecordStore, tenantStorage } from './records';
import { ADD_MAX_MS, claimEmail } from './sign-ins';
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
