import { describe, expect, it } from 'vitest';
import type { KeyValue } from './copies';
import { type Held, HELD_MS, heldPhotos, sweepHeld } from './heldPhotos';

const NOW = 1_800_000_000_000;
const lan = { company: 'demo', person: 'lan' };

function memory(): KeyValue & { held: Map<string, string> } {
  const held = new Map<string, string>();
  return {
    held,
    get: (key) => Promise.resolve(held.get(key)),
    set: (key, value) => Promise.resolve(held.set(key, value)),
    del: (key) => Promise.resolve(held.delete(key)),
    keys: () => Promise.resolve([...held.keys()]),
  };
}

const photo = (id: string, takenAt = NOW): Held => ({
  id,
  picture: `data:image/jpeg;base64,${id}`,
  takenAt,
  source: 'camera',
  place: { missing: 'denied' },
  placeWords: null,
});

describe('the photos held on the device', () => {
  it('keeps each photo by the delivery until it is removed, the same one again once', async () => {
    const kv = memory();
    const store = heldPhotos(kv, lan, () => NOW);
    await Promise.all([store.add('d1', photo('a')), store.add('d1', photo('b'))]);
    await store.add('d1', photo('a'));
    await store.add('d2', photo('c'));
    // a page opened again reads them
    expect(await heldPhotos(kv, lan, () => NOW).read('d1')).toEqual([photo('b'), photo('a')]);
    expect(await store.deliveries()).toEqual(['d1', 'd2']);
    await store.remove('d1', ['a', 'b']);
    expect(await store.read('d1')).toEqual([]);
    expect(await store.deliveries()).toEqual(['d2']);
    expect(kv.held.size).toBe(1);
  });

  it('is read by no other person and no other company on the same phone, and a sign-out takes one person’s', async () => {
    const kv = memory();
    const mine = heldPhotos(kv, lan, () => NOW);
    const hers = heldPhotos(kv, { company: 'demo', person: 'mai' }, () => NOW);
    const theirs = heldPhotos(kv, { company: 'other', person: 'lan' }, () => NOW);
    await mine.add('d1', photo('a'));
    await hers.add('d1', photo('b'));
    expect(await theirs.read('d1')).toEqual([]);
    expect(await theirs.deliveries()).toEqual([]);
    expect(await hers.read('d1')).toEqual([photo('b')]);
    await mine.forget();
    expect(await mine.read('d1')).toEqual([]);
    expect(await hers.read('d1')).toEqual([photo('b')]);
  });

  it('lets a photo go after seven days, when read and at the sweep', async () => {
    const kv = memory();
    await heldPhotos(kv, lan, () => NOW).add('d1', photo('old', NOW - HELD_MS));
    await heldPhotos(kv, lan, () => NOW - HELD_MS).add('d2', photo('older', NOW - HELD_MS));
    kv.held.set('credo.other', 'untouched');
    expect(await heldPhotos(kv, lan, () => NOW).read('d1')).toEqual([]);
    expect(await heldPhotos(kv, lan, () => NOW).deliveries()).toEqual([]);
    await sweepHeld(kv, NOW);
    expect([...kv.held.keys()]).toEqual(['credo.other']);
  });

  it('reads what is no photo as none', async () => {
    const kv = memory();
    const store = heldPhotos(kv, lan, () => NOW);
    await store.add('d1', photo('a'));
    const [key] = [...kv.held.keys()];
    for (const text of ['not json', '{}', '[null, 3, {"id": 1}]']) {
      kv.held.set(key, text);
      expect(await store.read('d1')).toEqual([]);
    }
  });

  it('does nothing, and fails nothing, where the device refuses the storage', async () => {
    const refuse = () => Promise.reject(new Error('refused'));
    const kv: KeyValue = { get: refuse, set: refuse, del: refuse, keys: refuse };
    const store = heldPhotos(kv, lan);
    await store.add('d1', photo('a'));
    await store.remove('d1', ['a']);
    await store.forget();
    await sweepHeld(kv, NOW);
    expect(await store.read('d1')).toEqual([]);
    expect(await store.deliveries()).toEqual([]);
  });
});
