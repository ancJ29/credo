import { recordKeys } from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage, freshTenant } from '../../tests/c-storage';
import { compareCompany, copyCompany, hashCompany } from './company-copy';
import { type RecordStore, tenantStorage } from './records';

type Tenant = Awaited<ReturnType<typeof freshTenant>>;

/** The copied company, a company whose id begins with it, and a third. */
const COPIED = 'co-a1';
const NEIGHBOUR = 'co-a1x';
const OTHER = 'co-z';
const SESSIONS = 1300;
const PHOTOS = 120;
const NEIGHBOUR_RECORDS = 700;
const OTHER_RECORDS = 2500 - SESSIONS - PHOTOS - NEIGHBOUR_RECORDS;
/** About 40 KB a photo, so the company's photos alone pass one 4 MiB page. */
const photo = 'p'.repeat(40_000);

let from: RunningCStorage;
let to: RunningCStorage;
let source: Tenant;
beforeAll(async () => {
  from = await startCStorage(inject('cStorageBinary'));
  to = await startCStorage(inject('cStorageBinary'));
  source = await freshTenant(from);
  await seed(source.client, COPIED, SESSIONS, PHOTOS);
  await seed(source.client, NEIGHBOUR, NEIGHBOUR_RECORDS, 0);
  await seed(source.client, OTHER, OTHER_RECORDS, 0);
}, 120_000);
afterAll(async () => {
  await from.stop();
  await to.stop();
});

/** Sessions `c0000…` and photos, 50 writes at once. */
async function seed(store: RecordStore, id: string, sessions: number, photos: number) {
  const keys = recordKeys.tenant(id);
  const writes = [
    ...Array.from({ length: sessions }, (_, i) => {
      const n = String(i).padStart(4, '0');
      return () => store.putRecord(keys.session(`c${n}`), { id: `c${n}`, name: `Khách ${n}` });
    }),
    ...Array.from({ length: photos }, (_, i) => {
      return () => store.putRecord(keys.deliveryPhoto(`r${i}`), { photo });
    }),
  ];
  for (let at = 0; at < writes.length; at += 50)
    await Promise.all(writes.slice(at, at + 50).map((write) => write()));
}

/** Every record of a company with its tag, in key order: the same until one of them is written. With
 * `'data'`, with what it holds instead, which is how two boxes are compared: each makes its own tags. */
async function held(store: RecordStore, id: string, by: 'tag' | 'data' = 'tag') {
  const all: string[] = [];
  let after: string | undefined;
  for (;;) {
    const page = await store.listRecords(recordKeys.tenant(id).all, after);
    all.push(...page.records.map((r) => `${r.key}@${JSON.stringify(r[by])}`));
    if (!page.more) return all;
    after = page.records[page.records.length - 1].key;
  }
}

/** A fresh target holding two other companies: the copied one's neighbour, newer than the source's,
 * and one the source lacks. */
async function target() {
  const tenant = await freshTenant(to);
  await seed(tenant.client, NEIGHBOUR, 5, 0);
  await tenant.client.putRecord(recordKeys.tenant(NEIGHBOUR).session('c0000'), {
    id: 'c0000',
    name: 'Mới hơn',
  });
  await seed(tenant.client, 'co-q', 3, 0);
  return tenant;
}

const pair = (t: Tenant) =>
  [tenantStorage(source.client, COPIED), tenantStorage(t.client, COPIED)] as const;

/** Copies until done, `bound` changes a call, from where the last call ended. */
async function copyAll(t: Tenant, bound?: number) {
  const [a, b] = pair(t);
  let after: string | undefined;
  let copied = 0;
  let removed = 0;
  for (;;) {
    const step = await copyCompany(a, b, { after, bound });
    copied += step.copied;
    removed += step.removed;
    after = step.after;
    if (step.done) return { copied, removed };
  }
}

describe('a company copied to a second store', () => {
  it('leaves the target holding the source’s records, each with its data, the other companies as they were and the source unread-only', async () => {
    const t = await target();
    const total = SESSIONS + PHOTOS;
    const sourceBefore = [
      await held(source.client, COPIED),
      await held(source.client, NEIGHBOUR),
      await held(source.client, OTHER),
    ];
    const copied = await held(source.client, COPIED, 'data');
    const neighbourBefore = await held(t.client, NEIGHBOUR);
    const otherBefore = await held(t.client, 'co-q');

    const done = await copyAll(t);

    expect(done).toEqual({ copied: total, removed: 0 });
    expect(copied).toHaveLength(total);
    expect(await held(t.client, COPIED, 'data')).toEqual(copied);
    expect(await held(t.client, NEIGHBOUR)).toEqual(neighbourBefore);
    expect(await held(t.client, 'co-q')).toEqual(otherBefore);
    expect(await held(t.client, OTHER)).toEqual([]);
    expect([
      await held(source.client, COPIED),
      await held(source.client, NEIGHBOUR),
      await held(source.client, OTHER),
    ]).toEqual(sourceBefore);
  }, 120_000);

  it('run again after a stop halfway ends equal, the compare naming how many differ until then', async () => {
    const t = await target();
    const [a, b] = pair(t);
    const total = SESSIONS + PHOTOS;

    const first = await copyCompany(a, b, { bound: 700 });
    expect(first).toMatchObject({ copied: 700, removed: 0, done: false });
    expect(await compareCompany(a, b)).toEqual({ records: total, differ: total - 700 });

    const second = await copyCompany(a, b, { after: first.after, bound: total });
    console.info(`a second run copied ${second.copied} of ${total} records`);
    expect(second).toMatchObject({ copied: total - 700, removed: 0, done: true });
    expect(await compareCompany(a, b)).toEqual({ records: total, differ: 0 });
    expect(await copyCompany(a, b)).toMatchObject({ copied: 0, removed: 0, done: true });
  }, 120_000);

  it('removes what the source lacks and puts back what changed, the neighbours keeping their newer records', async () => {
    const t = await target();
    const [a, b] = pair(t);
    const keys = recordKeys.tenant(COPIED);
    await t.client.putRecord(keys.session('c0003'), { id: 'c0003', name: 'Cũ' });
    await t.client.putRecord(keys.session('c0004'), { id: 'c0004', name: 'Cũ' });
    await t.client.putRecord(keys.session('c9998'), { id: 'c9998', name: 'Thừa' });
    await t.client.putRecord(keys.session('c9999'), { id: 'c9999', name: 'Thừa' });
    await t.client.putRecord(keys.deliveryPhoto('rzz'), { photo: 'thừa' });
    const neighbour = await held(t.client, NEIGHBOUR);

    const done = await copyAll(t);

    expect(done).toEqual({ copied: SESSIONS + PHOTOS, removed: 3 });
    expect(await compareCompany(a, b)).toEqual({ records: SESSIONS + PHOTOS, differ: 0 });
    expect(await t.client.getRecord(keys.session('c9998'))).toBeNull();
    expect(await held(t.client, NEIGHBOUR)).toEqual(neighbour);
  }, 120_000);

  it('stops on a record changed in the target after its walk, naming its kind, and never writes over it', async () => {
    const t = await target();
    const [a, b] = pair(t);
    const key = recordKeys.tenant(COPIED).session('c0001');
    await t.client.putRecord(key, { id: 'c0001', name: 'Cũ' });
    const listed: RecordStore = {
      ...b,
      async listRecords(prefix, after) {
        const page = await b.listRecords(prefix, after);
        await t.client.putRecord(key, { id: 'c0001', name: 'Mới hơn' });
        return page;
      },
    };

    await expect(
      copyCompany(a, { ...b, ...listed, tenantId: b.tenantId }, { bound: 5000 }),
    ).rejects.toThrow('a session record changed in the target during the copy');

    expect((await t.client.getRecord(key))?.data).toEqual({ id: 'c0001', name: 'Mới hơn' });
  }, 120_000);

  it('stops on an extra record changed in the target after its walk, and never removes it', async () => {
    const t = await target();
    const [a, b] = pair(t);
    const key = recordKeys.tenant(COPIED).session('c9999');
    await t.client.putRecord(key, { id: 'c9999', name: 'Thừa' });
    const listed: RecordStore = {
      ...b,
      async listRecords(prefix, after) {
        const page = await b.listRecords(prefix, after);
        await t.client.putRecord(key, { id: 'c9999', name: 'Thừa, mới hơn' });
        return page;
      },
    };

    await expect(
      copyCompany(a, { ...b, ...listed, tenantId: b.tenantId }, { bound: 5000 }),
    ).rejects.toThrow('a session record changed in the target');

    expect((await t.client.getRecord(key))?.data).toEqual({ id: 'c9999', name: 'Thừa, mới hơn' });
  }, 120_000);

  it('carries a list kept whole in one record of 5 MiB, more than a page of the store holds', async () => {
    const id = 'co-big';
    const key = recordKeys.tenant(id).products;
    const t = await freshTenant(to);
    await seed(source.client, id, 3, 0);
    const list = { records: Array.from({ length: 5 * 64 }, (_, at) => `${at} `.padEnd(16_384)) };
    await source.client.putRecord(key, list);
    const [a, b] = [tenantStorage(source.client, id), tenantStorage(t.client, id)];

    expect(await copyCompany(a, b)).toMatchObject({ copied: 4, removed: 0, done: true });

    expect(await compareCompany(a, b)).toEqual({ records: 4, differ: 0 });
    expect((await t.client.getRecord(key))?.data).toEqual(list);
  }, 120_000);

  it('compares without writing, and a source record changed after its copy turns it red', async () => {
    const t = await target();
    const [a, b] = pair(t);
    await copyAll(t);
    const targetBefore = await held(t.client, COPIED);

    expect(await compareCompany(a, b)).toEqual({ records: SESSIONS + PHOTOS, differ: 0 });
    const key = recordKeys.tenant(COPIED).session('c0007');
    const original = await source.client.getRecord(key);
    await source.client.putRecord(key, { id: 'c0007', name: 'Đổi sau khi chép' });
    try {
      expect(await compareCompany(a, b)).toEqual({ records: SESSIONS + PHOTOS, differ: 1 });
      expect(await held(t.client, COPIED)).toEqual(targetBefore);
      await t.client.putRecord(recordKeys.tenant(COPIED).session('c9999'), { id: 'c9999' });
      expect(await compareCompany(a, b)).toEqual({ records: SESSIONS + PHOTOS, differ: 2 });
    } finally {
      await source.client.putRecord(key, original?.data);
    }
  }, 120_000);

  it('fingerprints a company by its keys and data alone, writing nothing, the same on two stores once copied', async () => {
    const id = 'co-hash';
    const t = await freshTenant(to);
    await seed(source.client, id, 3, 0);
    const [a, b] = [tenantStorage(source.client, id), tenantStorage(t.client, id)];

    expect((await hashCompany(b)).records).toBe(0);
    expect((await hashCompany(a)).records).toBe(3);
    expect((await hashCompany(a)).hash).not.toBe((await hashCompany(b)).hash);
    await copyCompany(a, b);
    expect(await hashCompany(b)).toEqual(await hashCompany(a));
    await t.client.putRecord(recordKeys.tenant(id).session('c0001'), { id: 'c0001', name: 'Đổi' });
    expect((await hashCompany(b)).hash).not.toBe((await hashCompany(a)).hash);
  }, 120_000);
});
