import { describe, expect, it } from 'vitest';
import type { KeyValue } from './copies';
import { heldPhotos } from './heldPhotos';
import { sweepTyped, TYPED_MS, type TypedDraft, type TypedKey, typedOrders } from './typedOrders';

const NOW = 1_800_000_000_000;
const lan = { company: 'demo', person: 'lan' };
const at = (now: number) => ({ now: () => now });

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

const buyer = { name: '', phone: '', address: '', mapUrl: '' };
const draft = (note: string): TypedDraft => ({
  boxes: {
    customerId: 'C1',
    walkInOn: false,
    buyer,
    lines: [{ productId: 'P1', quantity: 2 }],
    note,
    orderedOn: null,
    deliverOn: '',
    own: {},
  },
  addRow: { productId: '', productText: '', quantityText: '' },
  urgent: false,
  language: 'vi',
});
const key: TypedKey = { form: 'new', id: 'f1' };
const noteOf = async (store: ReturnType<typeof typedOrders>, of = key) =>
  (await store.read(of))?.boxes.note;

describe('the orders typed and not saved', () => {
  it('keeps a form and an edit apart, lists the last changed first, and keeps the latest of quick changes', async () => {
    const kv = memory();
    let now = NOW;
    const store = typedOrders(kv, lan, { now: () => now });
    await Promise.all([store.write(key, draft('a')), store.write(key, draft('b'))]);
    now += 1;
    await store.write({ form: 'new', id: 'f2' }, draft('second'));
    await store.write(
      { form: 'order', id: 'f1' },
      { ...draft('edit'), from: { v: '1', boxes: draft('was').boxes } },
    );
    // a page opened again reads them
    const again = typedOrders(kv, lan, at(now));
    expect(await noteOf(again)).toBe('b');
    expect((await again.list('new')).map(({ id }) => id)).toEqual(['f2', 'f1']);
    expect((await again.read({ form: 'order', id: 'f1' }))?.from?.v).toBe('1');
    void again.write(key, draft('c'));
    await again.remove(key);
    expect(await again.read(key)).toBeUndefined();
  });

  it('is read by no other person and no other company, and a sign-out takes one person’s alone, photos by their own rule', async () => {
    const kv = memory();
    const mine = typedOrders(kv, lan, at(NOW));
    const hers = typedOrders(kv, { company: 'demo', person: 'mai' }, at(NOW));
    const theirs = typedOrders(kv, { company: 'other', person: 'lan' }, at(NOW));
    await mine.write(key, draft('mine'));
    await hers.write(key, draft('hers'));
    expect(await theirs.read(key)).toBeUndefined();
    expect(await theirs.list('new')).toEqual([]);
    expect(await noteOf(hers)).toBe('hers');
    const photo = {
      id: 'a',
      picture: 'data:,a',
      takenAt: NOW,
      source: 'camera',
      place: null,
      placeWords: null,
    } as const;
    await heldPhotos(kv, { company: 'demo', person: 'mai' }, () => NOW).add('d1', photo);
    await mine.discard({ form: 'new', id: 'f3' }, draft('dropped'));
    void mine.write(key, draft('under way'));
    await mine.forget();
    // nothing of this visit is written after the sign-out
    await mine.write(key, draft('late'));
    await mine.discard(key, draft('late'));
    expect(mine.discarded('f3')).toBeUndefined();
    expect(mine.discarded('f1')).toBeUndefined();
    expect(await typedOrders(kv, lan, at(NOW)).list('new')).toEqual([]);
    expect(await noteOf(hers)).toBe('hers');
    expect(await heldPhotos(kv, { company: 'demo', person: 'mai' }, () => NOW).read('d1')).toEqual([
      photo,
    ]);
    // signed in again, the person's orders are kept as before
    const next = typedOrders(kv, lan, at(NOW));
    await next.write(key, draft('again'));
    expect(await noteOf(next)).toBe('again');
  });

  it('writes nothing once nobody is signed in', async () => {
    const kv = memory();
    await typedOrders(kv, lan, { alive: () => false }).write(key, draft('a'));
    expect(kv.held.size).toBe(0);
  });

  it('holds a discarded order in memory alone until it is dismissed', async () => {
    const kv = memory();
    const store = typedOrders(kv, lan, at(NOW));
    await store.write(key, draft('a'));
    await store.discard(key, draft('a'));
    expect(kv.held.size).toBe(0);
    expect(store.discarded('f1')?.boxes.note).toBe('a');
    store.dismiss('f1');
    expect(store.discarded('f1')).toBeUndefined();
  });

  it('keeps another person’s discarded order when one signs out', async () => {
    const kv = memory();
    const mine = typedOrders(kv, lan, at(NOW));
    await mine.discard(key, draft('mine'));
    await typedOrders(kv, { company: 'demo', person: 'nam' }, at(NOW)).discard(key, draft('his'));
    await mine.forget();
    expect(mine.discarded('f1')).toBeUndefined();
    expect(
      typedOrders(kv, { company: 'demo', person: 'nam' }, at(NOW)).discarded('f1')?.boxes.note,
    ).toBe('his');
  });

  it('lets an order go after three days, when read and at the sweep, and reads an unknown shape as none', async () => {
    const kv = memory();
    await typedOrders(kv, lan, at(NOW - TYPED_MS)).write(key, draft('old'));
    await typedOrders(kv, lan, at(NOW - TYPED_MS + 1)).write(
      { form: 'new', id: 'f2' },
      draft('in'),
    );
    const store = typedOrders(kv, lan, at(NOW));
    expect(await store.read(key)).toBeUndefined();
    expect((await store.list('new')).map(({ id }) => id)).toEqual(['f2']);
    kv.held.set('typed|demo|mai|new|f4', 'not json');
    kv.held.set('typed|demo|mai|new|f5', '{"at": 1800000000000, "boxes": {}}');
    kv.held.set('held|demo|mai|d1', 'untouched');
    await sweepTyped(kv, NOW);
    expect([...kv.held.keys()].sort()).toEqual(['held|demo|mai|d1', 'typed|demo|lan|new|f2']);
  });

  it('keeps a line’s cells and the grid left open, and reads a broken one as none', async () => {
    const kv = memory();
    const store = typedOrders(kv, lan, at(NOW));
    const plain = draft('a');
    const cells = [{ of: { f1: 'M' }, quantity: 2 }];
    const whole: TypedDraft = {
      ...plain,
      boxes: { ...plain.boxes, lines: [{ productId: 'P1', quantity: 2, cells }] },
      grid: { productId: 'P1', texts: { '["M"]': '2,' } },
    };
    await store.write(key, whole);
    expect(await store.read(key)).toMatchObject(whole);
    for (const broken of [
      { ...whole, grid: { productId: 'P1', texts: { a: 1 } } },
      { ...whole, grid: { texts: {} } },
      { ...whole, boxes: { ...whole.boxes, lines: [{ productId: 'P1', quantity: 2, cells: [] }] } },
    ]) {
      await store.write(key, broken as unknown as TypedDraft);
      expect(await store.read(key)).toBeUndefined();
    }
  });

  it('does nothing, and fails nothing, where the device refuses the storage', async () => {
    const refuse = () => Promise.reject(new Error('refused'));
    const kv: KeyValue = { get: refuse, set: refuse, del: refuse, keys: refuse };
    const store = typedOrders(kv, lan);
    await store.write(key, draft('a'));
    await store.remove(key);
    await store.forget();
    await sweepTyped(kv, NOW);
    expect(await store.read(key)).toBeUndefined();
    expect(await store.list('new')).toEqual([]);
  });
});

describe('a kept form read back', () => {
  it('holds a buyer’s pin and the order it was copied from, and is dropped where the pin is not whole', async () => {
    const kv = memory();
    const pin = { lat: 10.7, lng: 106.7, address: '12 Lê Lợi' };
    const kept: TypedDraft = {
      ...draft('a'),
      boxes: { ...draft('a').boxes, buyer: { ...buyer, address: pin.address, pin } },
      copy: { id: 'O1', number: 'DH-1' },
    };
    await typedOrders(kv, lan, at(NOW)).write(key, kept);
    const read = await typedOrders(kv, lan, at(NOW)).read(key);
    expect(read?.boxes.buyer.pin).toEqual(pin);
    expect(read?.copy).toEqual({ id: 'O1', number: 'DH-1' });

    const note = { text: 'n', customerId: 'C1' };
    const noted = { ...kept, copy: { id: 'O1', number: 'DH-1', note } };
    await typedOrders(kv, lan, at(NOW)).write(key, noted);
    expect((await typedOrders(kv, lan, at(NOW)).read(key))?.copy?.note).toEqual(note);
    await typedOrders(kv, lan, at(NOW)).write(key, {
      ...noted,
      copy: { ...noted.copy, note: { text: 1 } as never },
    });
    expect(await typedOrders(kv, lan, at(NOW)).read(key)).toBeUndefined();
    await typedOrders(kv, lan, at(NOW)).write(key, { ...kept, copy: { id: 'O1' } as never });
    expect(await typedOrders(kv, lan, at(NOW)).read(key)).toBeUndefined();
    await typedOrders(kv, lan, at(NOW)).write(key, kept);

    const [at0, stored] = [...kv.held][0];
    kv.held.set(at0, stored.replace('"lat":10.7', '"lat":"10.7"'));
    expect(await typedOrders(kv, lan, at(NOW)).read(key)).toBeUndefined();
  });
});

describe('the switch and the message of a typed order', () => {
  it('a form kept before the change still opens, and one with them is kept as typed', async () => {
    const store = typedOrders(memory(), lan, at(NOW));
    await store.write(key, draft('a'));
    expect(await noteOf(store)).toBe('a');
    const withThem = draft('b');
    await store.write(key, {
      ...withThem,
      boxes: { ...withThem.boxes, noLines: true, message: 'm', photos: ['p'] },
    });
    expect((await store.read(key))?.boxes).toMatchObject({ noLines: true, message: 'm' });
    for (const bad of [{ noLines: 'yes' }, { message: 1 }, { photos: 'p' }, { photos: [1] }]) {
      await store.write(key, { ...withThem, boxes: { ...withThem.boxes, ...bad } as never });
      expect(await store.read(key)).toBeUndefined();
    }
  });
});
