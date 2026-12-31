import {
  type ActivityEntry,
  type CStorageClient,
  CStorageError,
  customerRoutes,
  deliveryRoutes,
  newestOf,
  CUSTOMER_KIND,
  personActorId,
  startingConfig,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { docIn, putInList } from '../../tests/lists';
import { logTo, ordersTenant, PHOTO_ASK } from '../../tests/orders';
import { putPart } from '../../tests/settings';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const NOW = Date.UTC(2026, 9, 28, 9, 0, 0);
const SHOP = { address: 'Kho', lat: 10.8, lng: 106.6 };
/** About 2 km north of the shop, and 3 km. */
const DOOR = { lat: 10.818, lng: 106.6 };
const ELSEWHERE = { lat: 10.827, lng: 106.6 };

/** A client that records the keys it is asked for, and runs what the plan says before one is read or written. */
function watched() {
  const plan: {
    read?: (key: string) => void;
    write?: ((key: string) => Promise<void>) | undefined;
  } = {};
  const calls: string[] = [];
  const wrap = (client: CStorageClient): CStorageClient => ({
    ...client,
    async getRecord(key) {
      calls.push(`get ${key}`);
      plan.read?.(key);
      return await client.getRecord(key);
    },
    async putRecord(key, data, ifTag) {
      calls.push(`put ${key}`);
      await plan.write?.(key);
      return await client.putRecord(key, data, ifTag);
    },
  });
  return { plan, calls, wrap };
}

/** A company that ticked the setting, its shop's place set, with a driver who has no right to customers. */
async function setup(settings: object = { shopPlace: SHOP, placeFromPhoto: true }) {
  const logged: ActivityEntry[] = [];
  const store = watched();
  const w = await ordersTenant(cs, { wrap: store.wrap, now: () => NOW, activity: logTo(logged) });
  await putPart(w.t.client, w.t.id, 'config', { ...startingConfig('Acme'), ...settings });
  const driver = await w.t.staff('DRV-S', { department: { 'deliveries.canDeliver': true } });
  const keys = w.t.keys;

  /** An order given to the driver, its note waiting. */
  const sent = async (over: object = {}) => {
    const order = await w.confirmed(await w.made(over), driver);
    return await w.requestDoc(order.record.request!.id);
  };
  /** The driver's photo of a note, taken at `point`, and the report that delivers it. */
  const report = async (
    note: Awaited<ReturnType<typeof sent>>,
    point: { lat: number; lng: number } = DOOR,
    photo: { source?: 'camera' | 'file'; accuracy?: number } = {},
  ) => {
    const id = newId();
    const asked = await driver.call.send('POST', deliveryRoutes.photoAddress(note.record.id), {
      ...PHOTO_ASK,
      id,
      source: photo.source ?? 'camera',
      takenAt: NOW,
      place: { ...point, accuracy: photo.accuracy ?? 8, at: NOW },
    });
    expect(asked.statusCode).toBe(200);
    store.calls.length = 0;
    const press = () =>
      driver.call.send('POST', deliveryRoutes.deliver(note.record.id), {
        version: note.v,
        photos: [id],
      });
    const reply = await press();
    expect(reply.statusCode).toBe(200);
    return { press, reply };
  };
  const customer = async (id = w.ids.anh) => (await docIn(w.t.rootCall, 'customers', id)).record;
  /** The office's pin, or whatever else it writes on the customer. */
  const officeSets = async (extra: object) => {
    const was = await customer();
    await putInList(w.t.client, w.t.id, 'customers', {
      ...was,
      extra: { ...was.extra, ...extra },
    });
  };
  const placed = () => logged.filter((one) => one.action === 'customer.place');
  return { w, driver, keys, sent, report, customer, officeSets, placed, logged, store };
}

describe('the driver’s first good delivery photo of a customer nobody pinned', () => {
  it('gives the customer their place, by a driver with no right to customers, who still may not save one', async () => {
    const d = await setup();
    const note = await d.sent();
    await d.report(note);

    const after = await d.customer();
    expect(after.extra).toMatchObject({ ...DOOR, photoPins: [DOOR], address: '12 Lê Lợi' });
    const refused = await d.driver.call.send('PUT', customerRoutes.one(d.w.ids.anh), {
      name: 'Anh Hùng',
      extra: {},
      version: (await docIn(d.w.t.rootCall, 'customers', d.w.ids.anh)).v,
    });
    expect(refused.statusCode).toBe(403);
  });

  it('leaves the points photos gave out of an order and its delivery note, which keep the main address’s pin', async () => {
    const d = await setup();
    await d.officeSets({
      ...DOOR,
      addresses: [{ id: newId(), address: 'Kho', ...ELSEWHERE }],
      photoPins: [DOOR, ELSEWHERE],
    });
    const order = await d.w.made();
    const note = await d.sent();

    for (const extra of [order.record.customer.extra, note.record.customer.extra]) {
      expect(extra).toMatchObject(DOOR);
      expect(extra).not.toHaveProperty('photoPins');
      expect(extra).not.toHaveProperty('addresses');
    }
  });

  it('enters customer.place on the customer, by the driver, with the record before and after and the note’s id', async () => {
    const d = await setup();
    const note = await d.sent();
    await d.report(note);

    expect(d.placed()).toHaveLength(1);
    const [entry] = d.placed();
    expect(entry).toMatchObject({
      action: 'customer.place',
      targetId: d.w.ids.anh,
      actorId: personActorId(d.driver.employee.id),
      memo: {
        by: d.driver.employee.name,
        outcome: 'saved',
        deliveryId: note.record.id,
        before: { extra: { address: '12 Lê Lợi' } },
        after: { extra: DOOR, schemaVersion: newestOf(CUSTOMER_KIND) },
      },
    });
    expect((entry.memo.before as { extra: object }).extra).not.toHaveProperty('lat');
    // the delivery's own entry stands beside it
    expect(d.logged.filter((one) => one.action === 'delivery.deliver')).toHaveLength(1);
  });

  it.each([
    ['the setting is off', { shopPlace: SHOP }],
    ['no shop’s place is set', { placeFromPhoto: true }],
  ])('writes nothing and makes no call more where %s', async (_why, settings) => {
    const d = await setup(settings);
    await d.report(await d.sent());

    expect(d.store.calls).not.toContain(`get ${d.keys.customers}`);
    expect(d.store.calls.filter((call) => call.startsWith(`get ${d.keys.photo('')}`))).toEqual([]);
    expect((await d.customer()).extra).not.toHaveProperty('lat');
    expect(d.placed()).toEqual([]);
  });

  it('writes nothing for a second delivery, for a pin made by hand, or for the same report pressed again', async () => {
    const d = await setup();
    const [first, second] = [await d.sent(), await d.sent()];
    const { press } = await d.report(first);
    await d.report(second, ELSEWHERE);
    expect((await d.customer()).extra).toMatchObject({ ...DOOR, photoPins: [DOOR] });

    d.store.calls.length = 0;
    expect((await press()).statusCode).toBe(200);
    expect(d.store.calls).not.toContain(`put ${d.keys.customers}`);
    expect(d.placed()).toHaveLength(1);

    const hand = await setup();
    const note = await hand.sent();
    await hand.officeSets({ ...ELSEWHERE });
    await hand.report(note);
    expect((await hand.customer()).extra).toMatchObject(ELSEWHERE);
    expect((await hand.customer()).extra).not.toHaveProperty('photoPins');
    expect(hand.placed()).toEqual([]);
  });

  it('keeps a pin saved between its read of the customers and its write', async () => {
    const d = await setup();
    const note = await d.sent();
    let pinned = false;
    d.store.plan.write = async (key) => {
      if (key !== d.keys.customers || pinned) return;
      pinned = true;
      d.store.plan.write = undefined;
      await d.officeSets(ELSEWHERE);
    };
    await d.report(note);

    expect(pinned).toBe(true);
    expect((await d.customer()).extra).toMatchObject(ELSEWHERE);
    expect((await d.customer()).extra).not.toHaveProperty('photoPins');
    expect(d.placed()).toEqual([]);
  });

  it.each(['read', 'write'] as const)(
    'answers 200, delivered once, where the store fails on the %s of the customers’ list',
    async (what) => {
      const d = await setup();
      const note = await d.sent();
      const fail = (key: string) => {
        if (key === d.keys.customers) throw new CStorageError(503, 'down');
      };
      if (what === 'read') d.store.plan.read = fail;
      else d.store.plan.write = (key) => Promise.resolve().then(() => fail(key));
      const { press } = await d.report(note);
      d.store.plan.read = undefined;
      d.store.plan.write = undefined;

      const delivered = await d.w.requestDoc(note.record.id);
      expect(delivered.record.state).toBe('delivered');
      expect((await press()).statusCode).toBe(200);
      expect((await d.w.requestDoc(note.record.id)).v).toBe(delivered.v);
      expect((await d.customer()).extra).not.toHaveProperty('lat');
      expect(d.placed()).toEqual([]);
    },
  );

  it.each([
    ['a file’s photo', { source: 'file' as const }],
    ['a fix too far off', { accuracy: 500 }],
  ])('writes nothing from %s', async (_why, photo) => {
    const d = await setup();
    await d.report(await d.sent(), DOOR, photo);
    expect((await d.customer()).extra).not.toHaveProperty('lat');
    expect(d.placed()).toEqual([]);
  });

  it('writes nothing from a report that names no photo', async () => {
    const d = await setup();
    const note = await d.sent();
    await d.driver.call.send('POST', deliveryRoutes.photoAddress(note.record.id), {
      ...PHOTO_ASK,
      source: 'camera',
      takenAt: NOW,
      place: { ...DOOR, accuracy: 8, at: NOW },
    });
    const reply = await d.driver.call.send('POST', deliveryRoutes.deliver(note.record.id), {
      version: note.v,
    });
    expect(reply.statusCode).toBe(200);
    expect((await d.customer()).extra).not.toHaveProperty('lat');
    expect(d.placed()).toEqual([]);
  });

  it('writes nothing for a walk-in, a deleted customer or an address the customer no longer holds', async () => {
    const d = await setup();
    const walkIn = await d.sent({
      customerId: undefined,
      walkIn: { name: 'Khách lẻ', address: '12 Lê Lợi' },
    });
    await d.report(walkIn);
    expect((await d.customer()).extra).not.toHaveProperty('lat');

    const typed = await d.sent();
    await d.officeSets({ address: '99 Hai Bà Trưng' });
    await d.report(typed);
    expect((await d.customer()).extra).not.toHaveProperty('lat');

    const held = await d.customer(d.w.ids.lan);
    await putInList(d.w.t.client, d.w.t.id, 'customers', {
      ...held,
      extra: { address: '5 Trần Phú' },
    });
    const gone = await d.sent({ customerId: d.w.ids.lan });
    expect(gone.record.customer.extra['address']).toBe('5 Trần Phú');
    const lan = await docIn(d.w.t.rootCall, 'customers', d.w.ids.lan);
    const deleted = await d.w.t.rootCall.send('DELETE', customerRoutes.one(d.w.ids.lan), {
      version: lan.v,
    });
    expect(deleted.statusCode).toBe(200);
    await d.report(gone);
    expect(d.placed()).toEqual([]);
  });
});
