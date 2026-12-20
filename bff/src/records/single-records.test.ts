import {
  CStorageError,
  newFiledId,
  photoObjectKey,
  recordKeys,
  storedPhotoRecordSchema,
} from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { newId } from '../ids';
import { keepPhotos, type PhotoFiling, readPhotos, writePhoto } from './delivery-photos';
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
  photoId: undefined,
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
  placeWords: undefined,
  placeMissing: undefined,
};

type Link = { photos: { name: string; photo?: string }[] };
const linkOf = (held: Map<string, { data: unknown }>, request = REQUEST) =>
  held.get(KEYS.deliveryPhoto(request))?.data as Link;

describe('the photo records of a delivery', () => {
  it('is none until an address is asked for, then links the object and its own record, written again over itself', async () => {
    const { held, storage } = memory();
    expect(await keepPhotos(storage, REQUEST, undefined, true)).toBe(false);
    expect(await readPhotos(storage, REQUEST)).toBeNull();
    const name = await writePhoto(storage, FILING);
    expect(name).toMatch(/^ridge\/an-phat\/delivery\/2026-12-19\/[0-9A-Z]{26}\.jpg$/);
    expect(await keepPhotos(storage, REQUEST, undefined, true)).toBe(true);
    const [entry] = linkOf(held).photos;
    expect(entry.name).toBe(name);
    expect(name).toBe(
      photoObjectKey({
        env: 'ridge',
        code: 'an-phat',
        kind: 'delivery',
        day: '2026-12-19',
        id: entry.photo!,
        type: 'image/jpeg',
      }),
    );
    // who, when and which delivery: the record the link names, stamped with its form
    const record = storedPhotoRecordSchema.parse(held.get(KEYS.photo(entry.photo!))?.data);
    expect(record).toMatchObject({
      id: entry.photo,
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
    expect(await readPhotos(storage, REQUEST)).toEqual([
      { name, taken: { by: 'Minh', at: FILING.takenAt, source: 'camera' } },
    ]);
  });

  it('keeps the place in words with the place, and never alone', async () => {
    const { held, storage } = memory();
    await writePhoto(storage, { ...FILING, placeWords: '12 Nguyễn Huệ, Bến Nghé, Quận 1' });
    const id = linkOf(held).photos[0].photo!;
    expect(held.get(KEYS.photo(id))?.data).toMatchObject({
      place: FILING.place,
      placeWords: '12 Nguyễn Huệ, Bến Nghé, Quận 1',
    });
    const alone = memory();
    await writePhoto(alone.storage, {
      ...FILING,
      place: undefined,
      placeWords: 'a street',
      placeMissing: 'denied',
    });
    const other = linkOf(alone.held).photos[0].photo!;
    expect(alone.held.get(KEYS.photo(other))?.data).not.toHaveProperty('placeWords');
  });

  it('keeps why there is no place, and reads a record with no source as a file’s', async () => {
    const { held, storage } = memory();
    await writePhoto(storage, {
      ...FILING,
      source: undefined,
      place: undefined,
      placeMissing: 'denied',
    });
    const id = linkOf(held).photos[0].photo!;
    const kept = held.get(KEYS.photo(id))?.data as Record<string, unknown>;
    expect(kept).toMatchObject({ placeMissing: 'denied' });
    expect(kept).not.toHaveProperty('source');
    expect(kept).not.toHaveProperty('place');
    expect(await readPhotos(storage, REQUEST)).toMatchObject([{ taken: { source: 'file' } }]);
  });

  it('adds a photo a new id, overwrites a photo sent again by its own id, and refuses an id another delivery holds', async () => {
    const { held, storage } = memory();
    const mine = newId();
    const first = await writePhoto(storage, { ...FILING, photoId: mine });
    const other = await writePhoto(storage, FILING);
    expect(other).not.toBe(first);
    expect(linkOf(held).photos).toHaveLength(2);
    // the same id again: the entry and the record take the newest shot, in the same place
    const again = await writePhoto(storage, {
      ...FILING,
      photoId: mine,
      day: '2026-12-20',
      bytes: 99,
      takenAt: 5,
      receivedAt: 6,
    });
    expect(again).toContain('/2026-12-20/');
    expect(linkOf(held).photos.map(({ photo }) => photo)[0]).toBe(mine);
    expect(linkOf(held).photos).toHaveLength(2);
    expect(linkOf(held).photos[0].name).toBe(again);
    expect(held.get(KEYS.photo(mine))?.data).toMatchObject({ bytes: 99, takenAt: 5 });
    // another delivery's id
    const stranger = newFiledId('deliveries', '2026-12-19', newId());
    await expect(
      writePhoto(storage, { ...FILING, requestId: stranger, photoId: mine }),
    ).rejects.toMatchObject({
      status: 409,
    });
  });

  it('asks at most 20 addresses a delivery, a 21st being a 400 and the 20th photo sent again still allowed', async () => {
    const { held, storage } = memory();
    const ids = Array.from({ length: 20 }, () => newId());
    for (const photoId of ids) await writePhoto(storage, { ...FILING, photoId });
    await expect(writePhoto(storage, FILING)).rejects.toMatchObject({ status: 400 });
    await writePhoto(storage, { ...FILING, photoId: ids[19] });
    expect(linkOf(held).photos).toHaveLength(20);
  });

  it('keeps the photos named in the order named, the last five where none are named, and judges without writing where it is told not to', async () => {
    const { held, storage } = memory();
    const ids = Array.from({ length: 7 }, () => newId());
    for (const photoId of ids) await writePhoto(storage, { ...FILING, photoId });
    // a stale resend: judged, the link left as it is
    expect(await keepPhotos(storage, REQUEST, [ids[2], ids[0]], false)).toBe(true);
    expect(linkOf(held).photos).toHaveLength(7);
    expect(await keepPhotos(storage, REQUEST, [newId()], true)).toBe(false);
    expect(linkOf(held).photos).toHaveLength(7);
    expect(await keepPhotos(storage, REQUEST, [ids[2], ids[0]], true)).toBe(true);
    expect(linkOf(held).photos.map(({ photo }) => photo)).toEqual([ids[2], ids[0]]);
    // already as wanted: no write
    const tag = held.get(KEYS.deliveryPhoto(REQUEST))?.tag;
    expect(await keepPhotos(storage, REQUEST, [ids[2], ids[0]], true)).toBe(true);
    expect(held.get(KEYS.deliveryPhoto(REQUEST))?.tag).toBe(tag);
    // none named: the last five asked
    const more = memory();
    for (const photoId of ids) await writePhoto(more.storage, { ...FILING, photoId });
    expect(await keepPhotos(more.storage, REQUEST, undefined, true)).toBe(true);
    expect(linkOf(more.held).photos.map(({ photo }) => photo)).toEqual(ids.slice(2));
  });

  it('takes the back end’s time where the page sent none, and reads a link from before the list as a list of one', async () => {
    const { held, storage } = memory();
    await writePhoto(storage, { ...FILING, takenAt: undefined });
    const id = linkOf(held).photos[0].photo!;
    expect(held.get(KEYS.photo(id))?.data).toMatchObject({ takenAt: FILING.receivedAt });

    held.set(KEYS.deliveryPhoto('old'), { data: { name: 'tenant/old.jpg' }, tag: 'x' });
    expect(await readPhotos(storage, 'old')).toEqual([{ name: 'tenant/old.jpg', taken: null }]);
    expect(await keepPhotos(storage, 'old', undefined, true)).toBe(true);
    expect(held.get(KEYS.deliveryPhoto('old'))?.tag).toBe('x');
    // A link a later version wrote, with a field this one does not know, is read and its photo answered.
    held.set(KEYS.deliveryPhoto('later'), { data: { name: 'n.jpg', later: 1 }, tag: 'z' });
    expect(await readPhotos(storage, 'later')).toEqual([{ name: 'n.jpg', taken: null }]);
    // a link that names a record no longer there reads the same
    held.set(KEYS.deliveryPhoto('lost'), {
      data: { photos: [{ name: 'n.jpg', photo: newId() }] },
      tag: 'y',
    });
    expect(await readPhotos(storage, 'lost')).toEqual([{ name: 'n.jpg', taken: null }]);
  });

  it('writes a link from before the list over its tag, the old photo kept first, with a new photo id', async () => {
    const { held, storage } = memory();
    held.set(KEYS.deliveryPhoto(REQUEST), { data: { name: 'old/x.jpg' }, tag: 'x' });
    const name = await writePhoto(storage, FILING);
    expect(name).toContain('ridge/an-phat/delivery/');
    expect(linkOf(held).photos.map((one) => one.name)).toEqual(['old/x.jpg', name]);
  });

  it('is a fault where the record moved on every try', async () => {
    const { storage } = memory(true);
    await expect(writePhoto(storage, FILING)).rejects.toThrow(CStorageError);
    await expect(writePhoto(storage, FILING)).rejects.toThrow('moved on each of its tries');
  });

  it('is a fault where the link moved on every try of the kept photos', async () => {
    const { held, storage } = memory();
    const [a, b] = [newId(), newId()];
    await writePhoto(storage, { ...FILING, photoId: a });
    await writePhoto(storage, { ...FILING, photoId: b });
    // the same data, read from a store that refuses every write
    const frozen = memory(true);
    frozen.held.set(KEYS.deliveryPhoto(REQUEST), held.get(KEYS.deliveryPhoto(REQUEST))!);
    await expect(keepPhotos(frozen.storage, REQUEST, [b], true)).rejects.toThrow('link moved');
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
