import {
  CStorageError,
  newFiledId,
  photoObjectKey,
  recordKeys,
  storedPhotoRecordSchema,
} from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { newId } from '../ids';
import { hasPhotoRecord, type PhotoFiling, readPhoto, writePhoto } from './delivery-photos';
import { type RecordStore, tenantStorage } from './records';
import { spendSignUpKey } from './sign-up-key';
import { replaceQr, spendQr } from './staff-records';

const TENANT = newId();
const KEYS = recordKeys.tenant(TENANT);
const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

/** A store of records in memory; `rival` makes every write find the record moved, as a rival's does. */
function memory(rival = false) {
  const held = new Map<string, { data: unknown; tag: string }>();
  let tags = 0;
  const store = {
    getRecord: (key: string) => Promise.resolve(held.get(key) ?? null),
    putRecord: (key: string, data: unknown, ifTag: string | null) => {
      if (rival || (held.get(key)?.tag ?? null) !== ifTag) return Promise.resolve('moved' as const);
      const tag = `t${++tags}`;
      held.set(key, { data, tag });
      return Promise.resolve({ tag });
    },
    putRecords: (writes: { key: string; data: unknown; ifTag: string | null }[]) => {
      if (rival || writes.some((w) => (held.get(w.key)?.tag ?? null) !== w.ifTag))
        return Promise.resolve('moved' as const);
      return Promise.resolve({
        tags: writes.map(({ key, data }) => {
          const tag = `t${++tags}`;
          held.set(key, { data, tag });
          return tag;
        }),
      });
    },
    removeRecord: (key: string, ifTag: string) => {
      if (rival || held.get(key)?.tag !== ifTag) return Promise.resolve('moved' as const);
      held.delete(key);
      return Promise.resolve('removed' as const);
    },
  };
  return { held, storage: tenantStorage(store as unknown as RecordStore, TENANT) };
}

const REQUEST = newFiledId('deliveries', '2026-12-19', newId());
const FILING: PhotoFiling = {
  requestId: REQUEST,
  env: 'ridge',
  code: 'an-phat',
  day: '2026-12-19',
  type: 'image/jpeg',
  bytes: 1234,
  by: { id: 'e1'.padEnd(26, '0'), code: 'EMP-1', name: 'Minh' },
  takenAt: 1_766_100_000_000,
  receivedAt: 1_766_100_005_000,
  source: 'camera',
  place: { lat: 10.7769, lng: 106.7009, accuracy: 18.5, at: 1_766_100_004_000 },
  placeMissing: undefined,
};

describe('the photo record of a delivery', () => {
  it('is none until an address is asked for, then links the object and its own record, written again over itself', async () => {
    const { held, storage } = memory();
    expect(await hasPhotoRecord(storage, REQUEST)).toBe(false);
    expect(await readPhoto(storage, REQUEST)).toBeNull();
    const name = await writePhoto(storage, FILING);
    expect(name).toMatch(/^ridge\/an-phat\/delivery\/2026-12-19\/[0-9A-Z]{26}\.jpg$/);
    expect(await hasPhotoRecord(storage, REQUEST)).toBe(true);
    const link = held.get(KEYS.deliveryPhoto(REQUEST))?.data as { name: string; photo: string };
    expect(link.name).toBe(name);
    expect(name).toBe(
      photoObjectKey({
        env: 'ridge',
        code: 'an-phat',
        kind: 'delivery',
        day: '2026-12-19',
        id: link.photo,
        type: 'image/jpeg',
      }),
    );
    // who, when and which delivery: the record the link names, stamped with its form
    const record = storedPhotoRecordSchema.parse(held.get(KEYS.photo(link.photo))?.data);
    expect(record).toMatchObject({
      id: link.photo,
      kind: 'delivery',
      of: { kind: 'deliveries', id: REQUEST },
      key: name,
      type: 'image/jpeg',
      bytes: 1234,
      by: FILING.by,
      takenAt: FILING.takenAt,
      receivedAt: FILING.receivedAt,
      source: 'camera',
      place: FILING.place,
    });
    expect(record.placeMissing).toBeUndefined();
    expect(record.schemaVersion).toBeDefined();
    // the read gives who, when and how, and the place stays in the record
    expect(await readPhoto(storage, REQUEST)).toEqual({
      name,
      taken: { by: 'Minh', at: FILING.takenAt, source: 'camera' },
    });
  });

  it('keeps why there is no place, and reads a record with no source as a file’s', async () => {
    const { held, storage } = memory();
    await writePhoto(storage, {
      ...FILING,
      source: undefined,
      place: undefined,
      placeMissing: 'denied',
    });
    const id = (held.get(KEYS.deliveryPhoto(REQUEST))?.data as { photo: string }).photo;
    const kept = held.get(KEYS.photo(id))?.data as Record<string, unknown>;
    expect(kept).toMatchObject({ placeMissing: 'denied' });
    expect(kept).not.toHaveProperty('source');
    expect(kept).not.toHaveProperty('place');
    expect(await readPhoto(storage, REQUEST)).toMatchObject({
      taken: { source: 'file' },
    });
  });

  it('keeps the photo’s id on a retry of the same day, and takes a new one on another day, leaving the earlier record', async () => {
    const { held, storage } = memory();
    const first = await writePhoto(storage, FILING);
    const again = await writePhoto(storage, { ...FILING, bytes: 99, takenAt: 5, receivedAt: 6 });
    expect(again).toBe(first);
    const id = (held.get(KEYS.deliveryPhoto(REQUEST))?.data as { photo: string }).photo;
    // the record takes the newest shot
    expect(held.get(KEYS.photo(id))?.data).toMatchObject({ bytes: 99, takenAt: 5 });
    const next = await writePhoto(storage, { ...FILING, day: '2026-12-20' });
    expect(next).not.toBe(first);
    expect(next).toContain('/2026-12-20/');
    const link = held.get(KEYS.deliveryPhoto(REQUEST))?.data as { name: string; photo: string };
    expect(link.name).toBe(next);
    expect(link.photo).not.toBe(id);
    expect(held.has(KEYS.photo(id))).toBe(true);
  });

  it('takes the back end’s time where the page sent none, and reads a link from before the record with no time', async () => {
    const { held, storage } = memory();
    await writePhoto(storage, { ...FILING, takenAt: undefined });
    const id = (held.get(KEYS.deliveryPhoto(REQUEST))?.data as { photo: string }).photo;
    expect(held.get(KEYS.photo(id))?.data).toMatchObject({ takenAt: FILING.receivedAt });

    held.set(KEYS.deliveryPhoto('old'), { data: { name: 'tenant/old.jpg' }, tag: 'x' });
    expect(await readPhoto(storage, 'old')).toEqual({ name: 'tenant/old.jpg', taken: null });
    // A link a later version wrote, with a field this one does not know, is read and its photo answered.
    held.set(KEYS.deliveryPhoto('later'), { data: { name: 'n.jpg', later: 1 }, tag: 'z' });
    expect(await readPhoto(storage, 'later')).toEqual({ name: 'n.jpg', taken: null });
    // a link that names a record no longer there reads the same
    held.set(KEYS.deliveryPhoto('lost'), { data: { name: 'n.jpg', photo: newId() }, tag: 'y' });
    expect(await readPhoto(storage, 'lost')).toEqual({ name: 'n.jpg', taken: null });
  });

  it('writes a link from before the record over its tag, with a new photo id', async () => {
    const { held, storage } = memory();
    held.set(KEYS.deliveryPhoto(REQUEST), { data: { name: 'old/x.jpg' }, tag: 'x' });
    const name = await writePhoto(storage, FILING);
    expect(name).toContain('ridge/an-phat/delivery/');
    expect(held.get(KEYS.deliveryPhoto(REQUEST))?.data).toMatchObject({ name });
  });

  it('is a fault where the record moved on every try', async () => {
    const { storage } = memory(true);
    await expect(writePhoto(storage, FILING)).rejects.toThrow(CStorageError);
    await expect(writePhoto(storage, FILING)).rejects.toThrow('moved on each of its tries');
  });
});

describe('a person’s one-time sign-in and the sign-up key', () => {
  it('is replaced over what it held, and spent once: the second spend finds it moved', async () => {
    const { held, storage } = memory();
    await replaceQr(storage, 'p1', { hash: HASH_A, expiresAt: 1 });
    await replaceQr(storage, 'p1', { hash: HASH_B, expiresAt: 2 });
    const tag = held.get(KEYS.signInQr('p1'))?.tag as string;
    expect(held.get(KEYS.signInQr('p1'))?.data).toEqual({ hash: HASH_B, expiresAt: 2 });
    expect(await spendQr(storage, 'p1', 'old')).toBe('moved');
    expect(await spendQr(storage, 'p1', tag)).toBe('spent');
    expect(held.has(KEYS.signInQr('p1'))).toBe(false);
  });

  it('spends the key’s record over its tag, once', async () => {
    const { held, storage } = memory();
    held.set(KEYS.signUpKey, { data: {}, tag: 'k1' });
    expect(await spendSignUpKey(storage, 'k0')).toBe('moved');
    expect(await spendSignUpKey(storage, 'k1')).toBe('spent');
    expect(await spendSignUpKey(storage, 'k1')).toBe('moved');
  });

  it('is a fault where the QR record moved on every try', async () => {
    const { storage } = memory(true);
    await expect(replaceQr(storage, 'p1', {})).rejects.toThrow('moved on every attempt');
  });
});
