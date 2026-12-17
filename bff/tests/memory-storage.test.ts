import { type CStorageClient, TAGS_PER_CALL, ULID, WRITES_PER_CALL } from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { freshTenant, type RunningCStorage, startCStorage } from './c-storage';
import { memoryStorage } from './memory-storage';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(() => cs.stop());

/** The tag a put answered, or none where the record had moved. */
const put = async (store: CStorageClient, key: string, data: unknown, ifTag?: string | null) => {
  const answer = await store.putRecord(key, data, ifTag);
  return answer === 'moved' ? null : answer.tag;
};

describe('c-storage and its stand-in in memory', () => {
  const stores: [string, () => Promise<CStorageClient>][] = [
    ['c-storage', async () => (await freshTenant(cs)).client],
    ['the stand-in', () => Promise.resolve(memoryStorage().storage)],
  ];

  it.each(stores)(
    'in %s, a put answers the tag a read, a list and a read of tags then give, and the same data written again moves it',
    async (_name, open) => {
      const store = await open();
      expect(await store.tags(['a.1', 'a.'])).toEqual(['', '']);

      const first = await put(store, 'a.1', { n: 1 }, null);
      expect(first).toMatch(ULID);
      expect(await store.getRecord('a.1')).toEqual({ data: { n: 1 }, tag: first });
      expect((await store.listRecords('a.')).records).toEqual([
        { key: 'a.1', data: { n: 1 }, tag: first },
      ]);
      const [list, record, none] = await store.tags(['a.', 'a.1', 'b.1']);
      expect([record, none]).toEqual([first, '']);
      expect(list).toMatch(ULID);

      const again = await put(store, 'a.1', { n: 1 });
      expect(again).not.toBe(first);
      const [listNow, recordNow] = await store.tags(['a.', 'a.1']);
      expect(recordNow).toBe(again);
      expect(listNow).not.toBe(list);
    },
  );

  it.each(stores)(
    'in %s, of two writers who read one tag one lands and the other is moved, and neither a refused write nor a removal of nothing moves the list',
    async (_name, open) => {
      const store = await open();
      const read = await put(store, 'a.1', { n: 1 });

      const landed = await Promise.all([2, 3].map((n) => put(store, 'a.1', { n }, read)));

      expect(landed.filter((tag) => tag === null)).toHaveLength(1);
      const list = await store.tags(['a.']);
      expect(await put(store, 'a.1', {}, null)).toBeNull();
      expect(await store.removeRecord('a.1', read!)).toBe('moved');
      expect(await store.removeRecord('a.2')).toBe('removed');
      expect(await store.tags(['a.'])).toEqual(list);
      const tag = landed.find((one) => one !== null)!;
      expect(await store.removeRecord('a.1', tag)).toBe('removed');
      expect(await store.getRecord('a.1')).toBeNull();
      expect(await put(store, 'a.1', {}, tag)).toBeNull();
      expect(await store.tags(['a.'])).not.toEqual(list);
    },
  );

  it.each(stores)(
    'in %s, several writes land together and renew each list once over, or a moved record writes none of them',
    async (_name, open) => {
      const store = await open();
      const read = await put(store, 'a.1', { n: 1 });
      const [orders] = await store.tags(['a.']);

      const refused = await store.putRecords([
        { key: 'b.1', data: { n: 9 }, ifTag: null },
        { key: 'a.1', data: { n: 9 }, ifTag: '0000000000ABCDEFGHJKMNPQRS' },
      ]);
      expect(refused).toBe('moved');
      expect(await store.getRecord('b.1')).toBeNull();
      expect(await store.tags(['a.', 'b.'])).toEqual([orders, '']);

      const landed = await store.putRecords([
        { key: 'b.1', data: { n: 2 }, ifTag: null },
        { key: 'a.1', data: { n: 2 }, ifTag: read },
      ]);
      if (landed === 'moved') throw new Error('the call was refused');
      expect(landed.tags).toHaveLength(2);
      expect(landed.tags[0]).toMatch(ULID);
      expect(await store.getRecord('b.1')).toEqual({ data: { n: 2 }, tag: landed.tags[0] });
      expect(await store.getRecord('a.1')).toEqual({ data: { n: 2 }, tag: landed.tags[1] });
      const [listA, listB] = await store.tags(['a.', 'b.']);
      expect(listA).not.toBe(orders);
      expect(listB).toMatch(ULID);
    },
  );

  it.each(stores)(
    'in %s, the tags of as many names as one call takes and one more are read whole, in the order of the names',
    async (_name, open) => {
      const store = await open();
      const names = Array.from({ length: TAGS_PER_CALL + 1 }, (_, n) => `a.${n}`);
      const first = await put(store, names[0], { n: 0 });
      const last = await put(store, names[TAGS_PER_CALL], { n: 1 });

      const tags = await store.tags(names);

      expect(tags).toHaveLength(TAGS_PER_CALL + 1);
      expect([tags[0], tags[TAGS_PER_CALL]]).toEqual([first, last]);
      expect(tags.slice(1, TAGS_PER_CALL).every((tag) => tag === '')).toBe(true);
    },
  );

  it.each(stores)(
    'in %s, a call of more writes than one call takes, or of none, is refused with a 400 and writes nothing',
    async (_name, open) => {
      const store = await open();
      const writes = Array.from({ length: WRITES_PER_CALL + 1 }, (_, n) => ({
        key: `a.${n}`,
        data: { n },
        ifTag: null,
      }));

      for (const refused of [writes, []]) {
        const error = await store.putRecords(refused).catch((e: unknown) => e);
        expect(error).toMatchObject({ status: 400 });
      }
      expect(await store.putRecords(writes.slice(0, WRITES_PER_CALL))).not.toBe('moved');
      expect(await store.getRecord(`a.${WRITES_PER_CALL}`)).toBeNull();
    },
  );
});
