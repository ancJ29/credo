import { describe, expect, it } from 'vitest';
import type { KeyValue } from './copies';
import { orderPhotos } from './heldPhotos';
import { letPhotosGo } from './orderPhotos';
import { type TypedDraft, typedOrders } from './typedOrders';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;
const lan = { company: 'demo', person: 'lan' };

function memory(): KeyValue & { held: Map<string, string> } {
  const held = new Map<string, string>();
  return {
    held,
    get: (key) => Promise.resolve(held.get(key)),
    set: (key, value) => Promise.resolve(void held.set(key, value)),
    del: (key) => Promise.resolve(void held.delete(key)),
    keys: () => Promise.resolve([...held.keys()]),
  };
}

/** A form kept that names these photos. */
const naming = (photos: string[]): TypedDraft => ({
  boxes: {
    customerId: '',
    walkInOn: false,
    buyer: { name: '', phone: '', address: '', mapUrl: '' },
    lines: [],
    note: '',
    photos,
    orderedOn: null,
    deliverOn: '',
    own: {},
  },
  addRow: { productId: '', productText: '', quantityText: '' },
  urgent: false,
  language: 'vi',
});

describe('the photos of what customers sent, on the device', () => {
  it('are kept for the page where the device refuses the write, and the store says so', async () => {
    const kv = memory();
    const full: KeyValue = { ...kv, set: () => Promise.reject(new Error('full')) };
    await expect(orderPhotos(memory(), lan).put('a', 'data:a')).resolves.toBe(true);
    await expect(orderPhotos(full, lan).put('a', 'data:a')).resolves.toBe(false);
    // another look at the same store, as the next draw of the app takes
    expect(await orderPhotos(full, lan).read(['a'])).toEqual({ a: 'data:a' });
    await orderPhotos(full, lan).remove('a');
    expect(await orderPhotos(full, lan).read(['a'])).toEqual({});
    await orderPhotos(full, lan).put('b', 'data:b');
    await orderPhotos(full, lan).forget();
    expect(await orderPhotos(full, lan).read(['b'])).toEqual({});
  });

  it('live as long as the form that names them is kept', async () => {
    const kv = memory();
    let at = NOW;
    const now = () => at;
    const photos = orderPhotos(kv, lan, now);
    await photos.put('a', 'data:a');
    at = NOW + 2 * DAY;
    await typedOrders(kv, lan, { now }).write({ form: 'new', id: 'x' }, naming(['a', 'gone']));
    at = NOW + 4 * DAY;
    expect(await photos.read(['a', 'gone'])).toEqual({ a: 'data:a' });
  });

  it('read as none where the device refuses the read, and a cancel lets go what was added alone', async () => {
    const kv = memory();
    await orderPhotos(kv, lan).put('a', 'data:a');
    const shut: KeyValue = { ...memory(), get: () => Promise.reject(new Error('refused')) };
    expect(await orderPhotos(shut, lan).read(['a'])).toEqual({});
    letPhotosGo({ orderPhotos: orderPhotos(kv, lan) });
    await orderPhotos(kv, lan).put('b', 'data:b');
    // one the order names stays
    letPhotosGo({ orderPhotos: orderPhotos(kv, lan) }, ['a', 'b'], ['a']);
    expect(await orderPhotos(kv, lan).read(['a', 'b'])).toEqual({ a: 'data:a' });
  });

  it('are not written by a store whose person has signed out', async () => {
    const kv = memory();
    const before = orderPhotos(kv, lan);
    await orderPhotos(kv, lan).forget();
    await expect(before.put('a', 'data:a')).resolves.toBe(false);
    expect([...kv.held.keys()]).toEqual([]);
    expect(await before.read(['a'])).toEqual({});
    // the next visit writes again
    await expect(orderPhotos(kv, lan).put('a', 'data:a')).resolves.toBe(true);
  });
});
