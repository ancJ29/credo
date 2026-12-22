import { describe, expect, it } from 'vitest';
import { KEEP_MS, createListKeep, forgetLists, sweepLists } from './listKeep';

const memory = () => {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};

const scope = { client: 'minh-phat', person: 'root' };

describe('what a list remembers of its narrowing', () => {
  it('keeps a state and reads it back, and a state with nothing set removes the keep', () => {
    const store = memory();
    const keep = createListKeep(store, () => 1000, scope);
    expect(keep.read('staff')).toBeNull();

    keep.write('staff', { q: 'lan' });
    expect(keep.read('staff')).toEqual({ q: 'lan' });
    expect(store.kept.size).toBe(1);

    keep.write('staff', {});
    expect(keep.read('staff')).toBeNull();
    expect(store.kept.size).toBe(0);
  });

  it('reads a state not used for 4 hours as none and removes it; just inside the 4 hours it stands', () => {
    const store = memory();
    let now = 0;
    const keep = createListKeep(store, () => now, scope);
    keep.write('staff', { q: 'lan' });

    now = KEEP_MS;
    expect(keep.read('staff')).toEqual({ q: 'lan' });
    keep.write('staff', { q: 'lan' });
    now = KEEP_MS * 2;
    expect(keep.read('staff')).toEqual({ q: 'lan' });

    now = KEEP_MS * 3 + 1;
    expect(keep.read('staff')).toBeNull();
    expect(store.kept.size).toBe(0);
  });

  it('reads anything unreadable as none and removes it', () => {
    const bad = [
      'not json',
      '"text"',
      'null',
      '[]',
      '{"at":"x","state":{"q":"a"}}',
      '{"at":1}',
      '{"at":1,"state":[]}',
      '{"at":1,"state":null}',
    ];
    for (const value of bad) {
      const store = memory();
      const keep = createListKeep(store, () => 1, scope);
      keep.write('staff', { q: 'a' });
      const [key] = [...store.kept.keys()];
      store.kept.set(key, value);
      expect(keep.read('staff')).toBeNull();
      expect(store.kept.size).toBe(0);
    }
  });

  it('never gives one person’s or one company’s state to another', () => {
    const store = memory();
    createListKeep(store, () => 1, scope).write('staff', { q: 'lan' });

    expect(createListKeep(store, () => 1, { ...scope, person: 'other' }).read('staff')).toBeNull();
    expect(createListKeep(store, () => 1, { ...scope, client: 'other' }).read('staff')).toBeNull();
    expect(createListKeep(store, () => 1, { ...scope, client: null }).read('staff')).toBeNull();
    expect(createListKeep(store, () => 1, scope).read('staff')).toEqual({ q: 'lan' });
  });

  it('forgets every kept list of one person alone: the staff, the customers, the products, the orders and the weeks of orders', () => {
    const store = memory();
    for (const list of [
      'staff',
      'customers',
      'products',
      'orders',
      'deliveries',
      'orderWeeks',
      'deliveryDays',
    ] as const) {
      createListKeep(store, () => 1, scope).write(list, { q: 'lan' });
      createListKeep(store, () => 1, { ...scope, person: 'other' }).write(list, { q: 'x' });
    }

    forgetLists(store, scope);

    for (const list of [
      'staff',
      'customers',
      'products',
      'orders',
      'deliveries',
      'orderWeeks',
      'deliveryDays',
    ] as const) {
      expect(createListKeep(store, () => 1, scope).read(list)).toBeNull();
      expect(createListKeep(store, () => 1, { ...scope, person: 'other' }).read(list)).toEqual({
        q: 'x',
      });
    }
  });
});

describe('the sweep at boot', () => {
  /** A store that can be listed; one index past its keys answers null, as a store may. */
  const listed = () => {
    const store = memory();
    return {
      ...store,
      get length() {
        return store.kept.size + 1;
      },
      key: (at: number) => [...store.kept.keys()][at] ?? null,
    };
  };

  it('removes the keeps not used for 4 hours and the unreadable ones, whoever’s, and leaves the rest', () => {
    const store = listed();
    createListKeep(store, () => 0, scope).write('staff', { q: 'old' });
    createListKeep(store, () => KEEP_MS, { ...scope, person: 'other' }).write('staff', {
      q: 'new',
    });
    store.setItem('credo.list.minh-phat.third.staff', 'not json');
    store.setItem('credo.session', 'not a keep');

    sweepLists(store, () => KEEP_MS + 1);

    expect([...store.kept.keys()].sort()).toEqual([
      'credo.list.minh-phat.other.staff',
      'credo.session',
    ]);
  });

  it('leaves a store that cannot be listed as it is', () => {
    const store = memory();
    store.setItem('credo.list.a.b.staff', 'not json');

    sweepLists(store, () => 1);

    expect(store.kept.size).toBe(1);
  });
});
