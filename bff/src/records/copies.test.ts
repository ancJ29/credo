import {
  CUSTOMER_KIND,
  EVERY_SIGN_IN_METHOD,
  type HeldCopies,
  newestOf,
  NO_SWITCHES,
  PRODUCT_KIND,
  recordKeys,
  WITHHELD_DATA,
} from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../../tests/memory-storage';
import { putPart } from '../../tests/settings';
import { newId } from '../ids';
import { ANSWER_MAX_BYTES, copyNow, movedOf, type Sent } from './copies';
import { readSetup } from './staff-records';
import { type RecordStore, tenantStorage } from './records';
import { STOCK_LIST } from './stock';
import { change } from './whole';

const TAG = /^[0-9A-HJKMNP-TV-Z]{26}$/;

/** A person every right is given to, who is sent everything. */
const EVERYTHING: Sent = {
  sight: 'prices',
  copy: () => true,
  // asked only for a copy kept from the person, and none of the kinds so kept here is sent in part
  part: () => Promise.resolve(WITHHELD_DATA as never),
  personal: true,
  fields: true,
  reader: null,
};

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
  return { store, asked, id, storage: tenantStorage(through, id), keys: recordKeys.tenant(id) };
}

/** A company as the operator makes it, with the two parts every company has. */
async function madeCompany() {
  const made = company();
  await putPart(made.store, made.id, 'staff-switches', NO_SWITCHES);
  await putPart(made.store, made.id, 'signin-methods', EVERY_SIGN_IN_METHOD);
  made.asked.length = 0;
  return made;
}

describe('the version of a copy', () => {
  it('is, for the staff, the tags of the list and the sign-ins and the versions of the setup, the switches and the methods side by side, the list’s first, and the build', async () => {
    const { store, asked, id, storage, keys } = await madeCompany();
    const version = async (build = 'b1') => (await copyNow(storage, 'staff', build)).version;
    expect(await version()).toMatch(/^\.\.\.[0-9A-Z]{26}\.[0-9A-Z]{26}\.b1$/);
    const moves: (() => Promise<unknown>)[] = [
      () => store.putRecord(keys.employees, {}),
      () => store.putRecord(keys.user('emp-1'), {}),
      () => putPart(store, id, 'staff-setup', { departments: [], positions: [], extra: {} }),
      () => putPart(store, id, 'staff-switches', NO_SWITCHES),
      () => putPart(store, id, 'signin-methods', EVERY_SIGN_IN_METHOD),
    ];
    for (const move of moves) {
      const before = (await version()).split('.');
      await move();
      const after = (await version()).split('.');
      // one part moves with each record, and no other
      expect(after.filter((part, index) => part !== before[index])).toHaveLength(1);
    }
    const parts = (await version('b2')).split('.');
    expect(parts).toEqual([...Array<unknown>(5).fill(expect.stringMatching(TAG)), 'b2']);
    expect(parts[0]).toBe((await store.getRecord(keys.employees))?.tag);
    // a record of another kind is no part of it, and no record is read to make it
    await store.putRecord(keys.employeePhoto('x'), {});
    expect((await version('b2')).split('.')).toEqual(parts);
    expect(new Set(asked)).toEqual(new Set(['tags 2', 'get']));
  });

  it('is not moved by a colour, a picture’s group or a group shown, which the staff’s copy does not hold', async () => {
    const { store, id, storage } = await madeCompany();
    const before = (await copyNow(storage, 'staff', 'b1')).version;
    await putPart(store, id, 'config', { name: 'A new colour' });
    await putPart(store, id, 'settings-shown', { branding: false });
    expect((await copyNow(storage, 'staff', 'b1')).version).toBe(before);
  });

  it('is read from the setup the caller handed, with no read of the settings record', async () => {
    const { asked, storage } = await madeCompany();
    const read = await readSetup(storage);
    asked.length = 0;
    const now = await copyNow(storage, 'staff', 'b1', read);
    expect(now.version).toBe(`...${read.versions.switches}.${read.versions.methods}.b1`);
    expect(await now.data()).toMatchObject({ setup: read.setup });
    expect(asked.filter((call) => call === 'get')).toEqual([]);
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
  /** A copy carries a customer in the kind's newest form, whatever form the store holds. */
  const customersOf = (held: ReturnType<typeof list>) => ({
    records: held.records.map(({ v, record }) => ({
      v,
      record: { ...record, schemaVersion: newestOf(CUSTOMER_KIND) },
    })),
  });
  /** A copy carries a product as the store keeps it, in the kind's newest form. */
  const products = (...names: string[]) => ({
    records: list(...names).records.map(({ v, record }) => ({
      v,
      record: {
        ...record,
        unit: 'bao',
        price: 1,
        stocked: false,
        schemaVersion: newestOf(PRODUCT_KIND),
      },
    })),
  });

  /** Names that take so many bytes together. */
  const long = (bytes: number) =>
    Array.from({ length: Math.ceil(bytes / 200) }, (_, n) => `${n} `.padEnd(200, 'x'));

  it('are told of all that are held by one read of their tags, and only their lists are read, whole; a list no write has made is not asked for', async () => {
    const { store, asked, id, storage, keys } = await madeCompany();
    await store.putRecord(keys.customers, list('Mai'));
    const held: HeldCopies = {
      customers: (await copyNow(storage, 'customers', 'b1')).version,
      staff: (await copyNow(storage, 'staff', 'b1')).version,
      products: '',
      'deliveries/2026-12-13': '',
      'deliveries/2026-12-14': '',
    };
    asked.length = 0;
    expect(await movedOf(storage, held, 'b1', EVERYTHING)).toEqual({
      moved: {},
      left: [],
      faults: new Map(),
    });
    expect(asked).toEqual(['tags 6', 'get']);
    expect(Object.keys((await movedOf(storage, held, 'b2', EVERYTHING)).moved)).toEqual(['staff']);

    const now = list('Mai', 'Lan');
    const kept = await store.putRecord(keys.customers, now);
    await putPart(store, id, 'signin-methods', { ...EVERY_SIGN_IN_METHOD, qr: false });
    asked.length = 0;
    const { moved, left } = await movedOf(
      storage,
      { ...held, 'orders/2026-12-13': null },
      'b1',
      EVERYTHING,
    );
    expect(Object.keys(moved)).toEqual(['customers', 'staff', 'orders/2026-12-13']);
    expect(left).toEqual([]);
    expect(moved.customers).toEqual({
      version: (kept as { tag: string }).tag,
      data: customersOf(now),
    });
    // none held of a day nobody wrote: it is sent, empty, and the store is not asked for it
    expect(moved['orders/2026-12-13']).toEqual({ version: '', data: { records: [] } });
    expect(asked.filter((call) => call.startsWith('tags'))).toEqual(['tags 7']);
  });

  it('go in an answer in the order asked up to its most; those after are named and come whole in the next, and one larger than the most goes alone', async () => {
    const { store, storage, keys } = company();
    const customers = list(...long(ANSWER_MAX_BYTES * 0.6));
    const goods = products(...long(ANSWER_MAX_BYTES * 1.2));
    await store.putRecord(keys.customers, customers);
    await store.putRecord(keys.products, goods);
    const day = 'orders/2026-12-13' as const;

    const first = await movedOf(
      storage,
      { customers: null, products: null, [day]: null },
      'b1',
      EVERYTHING,
    );
    expect(first.moved).toEqual({
      customers: {
        version: expect.stringMatching(TAG) as string,
        data: customersOf(customers),
      },
    });
    expect(first.left).toEqual(['products', day]);

    const second = await movedOf(storage, { products: null, [day]: null }, 'b1', EVERYTHING);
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
      EVERYTHING,
    );

    expect(Object.keys(moved)).toEqual(['products']);
    expect(left).toEqual(['orders/2026-12-14']);
    expect([...faults.keys()]).toEqual(['customers', 'orders/2026-12-13']);
    expect(faults.get('customers')).toEqual(new Error('the customers record does not parse'));
  });

  it('leave the staff’s copy alone to fail where the settings cannot be read, and the others are sent', async () => {
    const { store, storage, keys } = company();
    await store.putRecord(keys.customers, list('Mai'));

    const { moved, left, faults } = await movedOf(
      storage,
      { staff: null, customers: null },
      'b1',
      EVERYTHING,
    );

    expect(Object.keys(moved)).toEqual(['customers']);
    expect(left).toEqual([]);
    expect([...faults]).toEqual([['staff', new Error('the staff switches do not parse')]]);
  });

  it('are read however many are asked for, in the order asked', async () => {
    const { storage } = company();
    const days = Array.from({ length: 20 }, (_, n) => `orders/2026-11-${String(n + 10)}` as const);
    const { moved, left } = await movedOf(
      storage,
      Object.fromEntries(days.map((day) => [day, null])),
      'b1',
      EVERYTHING,
    );
    expect(Object.keys(moved)).toEqual(days);
    expect(left).toEqual([]);
  });
});

describe('the copy of the lists’ own fields', () => {
  const field = {
    key: 'group',
    label: { vi: 'Nhóm', en: 'Group' },
    kind: 'text',
    options: [],
    inList: true,
  };

  it('is the settings record’s tag, which no build moves, and holds the fields of both lists', async () => {
    const { storage, id, store } = await madeCompany();
    const empty = await copyNow(storage, 'list-fields', 'b1');
    expect(empty.version).toMatch(TAG);
    expect(await empty.data()).toEqual({ customers: [], products: [] });

    await putPart(store, id, 'customer-setup', { customFields: [field] });
    const now = await copyNow(storage, 'list-fields', 'b2');
    expect(now.version).not.toBe(empty.version);
    expect(await now.data()).toEqual({ customers: [field], products: [] });

    await putPart(store, id, 'product-setup', { customFields: [field] });
    const both = await copyNow(storage, 'list-fields', 'b2');
    expect(both.version).not.toBe(now.version);
    expect(await both.data()).toEqual({ customers: [field], products: [field] });
    expect((await copyNow(storage, 'list-fields', 'b3')).version).toBe(both.version);
  });

  it('is read by one read of the settings record where it moved, and by none where it stands', async () => {
    const { asked, storage, store, id } = await madeCompany();
    const held = { 'list-fields': (await copyNow(storage, 'list-fields', 'b1')).version };
    asked.length = 0;
    expect(await movedOf(storage, held, 'b1', EVERYTHING)).toEqual({
      moved: {},
      left: [],
      faults: new Map(),
    });
    expect(asked).toEqual(['tags 1']);

    await putPart(store, id, 'customer-setup', { customFields: [field] });
    asked.length = 0;
    const { moved } = await movedOf(storage, held, 'b1', EVERYTHING);
    expect(Object.keys(moved)).toEqual(['list-fields']);
    expect(asked).toEqual(['tags 1', 'get']);
  });

  it('is the only copy a field added moves, and a part that does not read fails it alone', async () => {
    const { storage, store, id } = await madeCompany();
    const held: HeldCopies = {
      staff: (await copyNow(storage, 'staff', 'b1')).version,
      'list-fields': (await copyNow(storage, 'list-fields', 'b1')).version,
    };
    await putPart(store, id, 'customer-setup', { customFields: [field] });
    expect(Object.keys((await movedOf(storage, held, 'b1', EVERYTHING)).moved)).toEqual([
      'list-fields',
    ]);

    await putPart(store, id, 'customer-setup', 'broken');
    const { moved, faults } = await movedOf(storage, { ...held, staff: null }, 'b1', EVERYTHING);
    expect(Object.keys(moved)).toEqual(['staff']);
    expect([...faults]).toEqual([['list-fields', new Error('the customer setup does not parse')]]);

    await putPart(store, id, 'customer-setup', { customFields: [field] });
    await putPart(store, id, 'product-setup', 'broken');
    const products = await movedOf(storage, { ...held, staff: null }, 'b1', EVERYTHING);
    expect([...products.faults]).toEqual([
      ['list-fields', new Error('the product setup does not parse')],
    ]);
  });
});

describe('the copy of the stock', () => {
  it('is the stock list’s tag, whole, moved by a figure put and by nothing else, and is none while no figure was put', async () => {
    const { storage, store, id } = await madeCompany();
    const none = await copyNow(storage, 'stock', 'b1');
    expect(none.version).toBe('');
    expect(await none.data()).toMatchObject({ records: [] });

    const asking = { storage, log: { info: () => undefined } };
    await change(asking, STOCK_LIST, () => ({
      put: [{ id: 'p1', hand: 2_500, held: 0 }],
      answer: null,
    }));
    const now = await copyNow(storage, 'stock', 'b2');
    expect(now.version).toMatch(TAG);
    const data = (await now.data()) as { records: { record: unknown }[] };
    expect(data.records.map(({ record }) => record)).toMatchObject([
      { id: 'p1', hand: 2_500, held: 0 },
    ]);
    // a product saved or a setting changed leaves it where it stood
    await putPart(store, id, 'config', { name: 'A new colour' });
    expect((await copyNow(storage, 'stock', 'b3')).version).toBe(now.version);

    const held = { stock: now.version, products: null };
    const { moved } = await movedOf(storage, held, 'b1', EVERYTHING);
    expect(Object.keys(moved)).toEqual(['products']);
  });

  it('is read as empty, under the tag and a mark, where it is not sent to the person, by the copy and by the minute’s ask, and no list is read for it', async () => {
    const { storage } = await madeCompany();
    const asking = { storage, log: { info: () => undefined } };
    await change(asking, STOCK_LIST, () => ({
      put: [{ id: 'p1', hand: 2_500, held: 0 }],
      answer: null,
    }));
    const whole = await copyNow(storage, 'stock', 'b1');
    // the other copies are the same for the person
    const people = await copyNow(storage, 'customers', 'b1');

    const sent: Sent = { ...EVERYTHING, copy: (name) => name !== 'stock' };
    const bare = await movedOf(storage, { stock: '', customers: people.version }, 'b1', sent);
    const version = `${whole.version}.w`;
    expect(bare.moved).toEqual({ stock: { version, data: { records: [] } } });
    expect((await movedOf(storage, { stock: version }, 'b1', sent)).moved).toEqual({});
    // held at the tag the right gave: the list comes again, read as empty
    const taken = await movedOf(storage, { stock: whole.version }, 'b1', sent);
    expect(taken.moved.stock?.version).toBe(version);
  });
});
