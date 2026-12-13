import { EVERY_SIGN_IN_METHOD, type HeldCopies, NO_SWITCHES, recordKeys } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../../tests/memory-storage';
import { newId } from '../ids';
import { ANSWER_MAX_BYTES, copyNow, movedOf } from './copies';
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
    expect((await copyNow(storage, 'staff', 'b1')).version).toBe('.....b1');
    for (const key of [
      keys.employees,
      keys.user('emp-1'),
      keys.staffSetup,
      keys.staffSwitches,
      keys.signInMethods,
    ]) {
      const before = (await copyNow(storage, 'staff', 'b1')).version.split('.');
      await store.putRecord(key, {});
      const after = (await copyNow(storage, 'staff', 'b1')).version.split('.');
      // one part moves with each record, and no other
      expect(after.filter((part, index) => part !== before[index])).toHaveLength(1);
    }
    const { version } = await copyNow(storage, 'staff', 'b2');
    const parts = version.split('.');
    expect(parts).toEqual([...Array<unknown>(5).fill(expect.stringMatching(TAG)), 'b2']);
    expect(parts[0]).toBe((await store.getRecord(keys.employees))?.tag);
    // a record of another kind is no part of it, and no record is read to make it
    await store.putRecord(keys.employeePhoto('x'), {});
    expect((await copyNow(storage, 'staff', 'b2')).version).toBe(version);
    expect(new Set(asked)).toEqual(new Set(['tags 5']));
  });

  it('is, for a list kept whole, its record’s tag, which no build moves', async () => {
    const { store, storage, keys } = company();
    await store.putRecord(keys.products, {});
    const { version } = await copyNow(storage, 'products', 'b1');
    expect(version).toMatch(TAG);
    expect((await copyNow(storage, 'products', 'b2')).version).toBe(version);
  });
});

describe('the copies that moved', () => {
  const list = (...names: string[]) => ({
    records: names.map((name, n) => ({
      v: newId(),
      record: { id: newId(), code: `M-${n + 1}`, name, extra: {} },
    })),
  });
  const products = (...names: string[]) => ({
    records: list(...names).records.map(({ v, record }) => ({
      v,
      record: { ...record, unit: 'bao', price: 1, stocked: false },
    })),
  });

  /** Names that take so many bytes together. */
  const long = (bytes: number) =>
    Array.from({ length: Math.ceil(bytes / 200) }, (_, n) => `${n} `.padEnd(200, 'x'));

  it('are told of all that are held by one read of their tags, and only their lists are read, whole; a list no write has made is not asked for', async () => {
    const { store, asked, storage, keys } = company();
    await store.putRecord(keys.staffSwitches, NO_SWITCHES);
    await store.putRecord(keys.signInMethods, EVERY_SIGN_IN_METHOD);
    await store.putRecord(keys.customers, list('Mai'));
    const held: HeldCopies = {
      customers: (await copyNow(storage, 'customers', 'b1')).version,
      staff: (await copyNow(storage, 'staff', 'b1')).version,
      products: '',
      'deliveries/2026-12-13': '',
      'deliveries/2026-12-14': '',
    };
    asked.length = 0;
    expect(await movedOf(storage, held, 'b1')).toEqual({
      moved: {},
      left: [],
      faults: new Map(),
    });
    expect(asked).toEqual(['tags 9']);
    expect(Object.keys((await movedOf(storage, held, 'b2')).moved)).toEqual(['staff']);

    const now = list('Mai', 'Lan');
    const kept = await store.putRecord(keys.customers, now);
    await store.putRecord(keys.signInMethods, { ...EVERY_SIGN_IN_METHOD, qr: false });
    asked.length = 0;
    const { moved, left } = await movedOf(storage, { ...held, 'orders/2026-12-13': null }, 'b1');
    expect(Object.keys(moved)).toEqual(['customers', 'staff', 'orders/2026-12-13']);
    expect(left).toEqual([]);
    expect(moved.customers).toEqual({ version: (kept as { tag: string }).tag, data: now });
    // none held of a day nobody wrote: it is sent, empty, and the store is not asked for it
    expect(moved['orders/2026-12-13']).toEqual({ version: '', data: { records: [] } });
    expect(asked.filter((call) => call.startsWith('tags'))).toEqual(['tags 10']);
  });

  it('go in an answer in the order asked up to its most; those after are named and come whole in the next, and one larger than the most goes alone', async () => {
    const { store, storage, keys } = company();
    const customers = list(...long(ANSWER_MAX_BYTES * 0.6));
    const goods = products(...long(ANSWER_MAX_BYTES * 1.2));
    await store.putRecord(keys.customers, customers);
    await store.putRecord(keys.products, goods);
    const day = 'orders/2026-12-13' as const;

    const first = await movedOf(storage, { customers: null, products: null, [day]: null }, 'b1');
    expect(first.moved).toEqual({
      customers: { version: expect.stringMatching(TAG) as string, data: customers },
    });
    expect(first.left).toEqual(['products', day]);

    const second = await movedOf(storage, { products: null, [day]: null }, 'b1');
    expect(second.moved).toEqual({
      products: { version: expect.stringMatching(TAG) as string, data: goods },
    });
    expect(second.left).toEqual([day]);
  });

  it('that cannot be read are named with why, and take no room in the answer nor a place among those left out', async () => {
    const { store, storage, keys } = company();
    const goods = products(...long(ANSWER_MAX_BYTES));
    await store.putRecord(keys.customers, { records: 'none' });
    await store.putRecord(keys.products, goods);
    await store.putRecord(keys.orders('2026-12-13'), { records: 'none' });

    const { moved, left, faults } = await movedOf(
      storage,
      { customers: null, products: null, 'orders/2026-12-13': null, 'orders/2026-12-14': null },
      'b1',
    );

    expect(Object.keys(moved)).toEqual(['products']);
    expect(left).toEqual(['orders/2026-12-14']);
    expect([...faults.keys()]).toEqual(['customers', 'orders/2026-12-13']);
    expect(faults.get('customers')).toEqual(new Error('the customers record does not parse'));
  });

  it('are read however many are asked for, in the order asked', async () => {
    const { storage } = company();
    const days = Array.from({ length: 20 }, (_, n) => `orders/2026-11-${String(n + 10)}` as const);
    const { moved, left } = await movedOf(
      storage,
      Object.fromEntries(days.map((day) => [day, null])),
      'b1',
    );
    expect(Object.keys(moved)).toEqual(days);
    expect(left).toEqual([]);
  });
});
