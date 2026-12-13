import { type HeldCopies, recordKeys } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../../tests/memory-storage';
import { newId } from '../ids';
import { movedOf, versionOf } from './copies';
import { type RecordStore, tenantStorage } from './records';

const TAG = /^[0-9A-HJKMNP-TV-Z]{26}$/;

/** A company's records in memory, each call on the store named in `asked`. */
function company() {
  const { storage: store } = memoryStorage();
  const id = newId();
  const asked: string[] = [];
  const through: RecordStore = {
    ...store,
    tags: (names) => (asked.push(`tags ${names.length}`), store.tags(names)),
    getRecord: (key) => (asked.push('get'), store.getRecord(key)),
    listRecords: (...list) => (asked.push('list'), store.listRecords(...list)),
  };
  return { store, asked, storage: tenantStorage(through, id), keys: recordKeys.tenant(id) };
}

describe('the version of a copy', () => {
  it('is, for the staff, the tags of the list, the sign-ins and the setup’s three records side by side, the list’s first, and the build', async () => {
    const { store, asked, storage, keys } = company();
    expect(await versionOf(storage, 'staff', 'b1')).toEqual({ version: '.....b1', list: '' });
    for (const key of [
      keys.employees,
      keys.user('emp-1'),
      keys.staffSetup,
      keys.staffSwitches,
      keys.signInMethods,
    ]) {
      const before = (await versionOf(storage, 'staff', 'b1')).version.split('.');
      await store.putRecord(key, {});
      const after = (await versionOf(storage, 'staff', 'b1')).version.split('.');
      // one part moves with each record, and no other
      expect(after.filter((part, index) => part !== before[index])).toHaveLength(1);
    }
    const { version, list } = await versionOf(storage, 'staff', 'b2');
    const parts = version.split('.');
    expect(parts).toEqual([...Array<unknown>(5).fill(expect.stringMatching(TAG)), 'b2']);
    expect(list).toBe(parts[0]);
    expect(list).toBe((await store.getRecord(keys.employees))?.tag);
    // a record of another kind is no part of it, and no record is read to make it
    await store.putRecord(keys.employeePhoto('x'), {});
    expect((await versionOf(storage, 'staff', 'b2')).version).toBe(version);
    expect(new Set(asked)).toEqual(new Set(['tags 5']));
  });

  it('is, for a list kept whole, its record’s tag, which no build moves', async () => {
    const { store, storage, keys } = company();
    await store.putRecord(keys.products, {});
    const { version, list } = await versionOf(storage, 'products', 'b1');
    expect(version).toMatch(TAG);
    expect(list).toBe(version);
    expect((await versionOf(storage, 'products', 'b2')).version).toBe(version);
  });
});

describe('the copies that moved', () => {
  it('are told of all that are held by one read of their tags', async () => {
    const { store, asked, storage, keys } = company();
    await store.putRecord(keys.customers, {});
    const held: HeldCopies = {
      customers: (await versionOf(storage, 'customers', 'b1')).version,
      staff: (await versionOf(storage, 'staff', 'b1')).version,
      products: '',
      'deliveries/2026-12-13': '',
      'deliveries/2026-12-14': '',
    };
    asked.length = 0;
    expect(await movedOf(storage, held, 'b1')).toEqual([]);
    expect(asked).toEqual(['tags 9']);
    expect(await movedOf(storage, held, 'b2')).toEqual(['staff']);
    await store.putRecord(keys.customers, {});
    await store.putRecord(keys.signInMethods, {});
    await store.putRecord(keys.deliveries('2026-12-14'), {});
    expect(await movedOf(storage, held, 'b1')).toEqual([
      'customers',
      'staff',
      'deliveries/2026-12-14',
    ]);
  });
});
