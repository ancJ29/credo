import { recordKeys } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { newId } from '../ids';
import { hasPhotoRecord, readPhotoName, writePhotoName } from './delivery-photos';
import { nextNumber } from './numbering';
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
    removeRecord: (key: string, ifTag: string) => {
      if (rival || held.get(key)?.tag !== ifTag) return Promise.resolve('moved' as const);
      held.delete(key);
      return Promise.resolve('removed' as const);
    },
  };
  return { held, storage: tenantStorage(store as unknown as RecordStore, TENANT) };
}

describe('the photo record of a delivery', () => {
  it('is none until an address is asked for, then holds the object’s name, written again over itself', async () => {
    const { storage } = memory();
    expect(await hasPhotoRecord(storage, 'r1')).toBe(false);
    expect(await readPhotoName(storage, 'r1')).toBeNull();
    const name = await writePhotoName(storage, 'r1');
    expect(name).toBe(KEYS.deliveryPhotoObject('r1'));
    expect(await hasPhotoRecord(storage, 'r1')).toBe(true);
    expect(await readPhotoName(storage, 'r1')).toBe(name);
    expect(await writePhotoName(storage, 'r1')).toBe(name);
  });

  it('is a fault where the record moved on every try', async () => {
    const { storage } = memory(true);
    await expect(writePhotoName(storage, 'r1')).rejects.toThrow('moved on each of its tries');
  });
});

describe('the numbers of orders and requests', () => {
  it('counts each kind on, and gives an id seen again the number it was given', async () => {
    const { storage } = memory();
    expect(await nextNumber(storage, 'orders', { id: 'a', day: '2026-11-04' })).toEqual({
      number: 1,
    });
    expect(await nextNumber(storage, 'requests')).toEqual({ number: 1 });
    expect(await nextNumber(storage, 'orders', { id: 'b', day: '2026-11-04' })).toEqual({
      number: 2,
    });
    expect(await nextNumber(storage, 'orders', { id: 'a', day: '2026-11-04' })).toEqual({
      id: 'a',
      day: '2026-11-04',
      number: 1,
    });
    expect(await nextNumber(storage, 'orders')).toEqual({ number: 3 });
  });

  it('is a fault where the record moved on every try', async () => {
    const { storage } = memory(true);
    await expect(nextNumber(storage, 'requests')).rejects.toThrow('moved on each of its tries');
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
