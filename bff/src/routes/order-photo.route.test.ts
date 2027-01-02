import {
  type ActivityEntry,
  deliveryRoutes,
  messagePhotosReplySchema,
  newFiledId,
  NO_LINES_REFUSED,
  orderRoutes,
  PHOTO_ARRIVED,
  PHOTOS_UNSENT,
  ROUTES,
  vietnamAt,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { filePhoto, markArrived } from '../records/order-photos';
import { tenantStorage } from '../records/records';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, logTo, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const PHOTO = { type: 'image/jpeg', bytes: 400_000 };

/** A company that takes orders with no products, and the calls of its photos. */
async function taking(options: Parameters<typeof ordersTenant>[1] = {}) {
  const w = await ordersTenant(cs, options);
  await putPart(w.t.client, w.t.id, 'config', {
    name: 'Shop',
    colour: '#2f7d6d',
    languages: ['vi'],
    defaultLanguage: 'vi',
    orderByMessage: true,
  });
  type Call = typeof w.office.call;
  const ask = (order: string, id: string, call: Call = w.office.call, over: object = {}) =>
    call.send('POST', orderRoutes.photoAddress(order), { id, ...PHOTO, ...over });
  const sent = (order: string, id: string, call: Call = w.office.call) =>
    call.send('POST', orderRoutes.photoSent(order), { id });
  /** A draft with no products that names `count` photos, none sent. */
  const drafted = async (count = 1) => {
    const photos = Array.from({ length: count }, () => newId());
    const doc = await w.made({ lines: [], noLines: true, message: { photos } });
    return { doc, id: doc.record.id, photos };
  };
  const arrive = async (order: string, id: string) => {
    expect((await ask(order, id)).statusCode).toBe(200);
    expect((await sent(order, id)).statusCode).toBe(200);
  };
  const confirm = (id: string, version: string) =>
    w.office.call.send('POST', orderRoutes.confirm(id), { version });
  const listed = async (url: string, call: Pick<Call, 'get'> = w.office.call) => {
    const reply = await call.get(url);
    expect(reply.statusCode).toBe(200);
    return messagePhotosReplySchema.parse(reply.json()).photos.map(({ id }) => id);
  };
  return { w, ask, sent, drafted, arrive, confirm, listed };
}

const detailsOf = (reply: { json: () => unknown }) =>
  (reply.json() as { details?: string }).details;

describe('the photos of an order by what the customer sent', () => {
  it('may be asked for and said sent by whoever writes orders, and read by whoever sees them', async () => {
    const { w, ask, sent, drafted, listed } = await taking();
    const { id, photos } = await drafted();
    const maker = await w.t.staff('MAKER', { own: { 'orders.canCreate': true } });
    const editor = await w.t.staff('EDITOR', { own: { 'orders.canEdit': true } });
    // whoever may only create, on a draft another made, is refused too
    for (const call of [w.viewer.call, w.someone.call, maker.call]) {
      expect((await ask(id, photos[0], call)).statusCode).toBe(403);
      expect((await sent(id, photos[0], call)).statusCode).toBe(403);
    }
    expect((await ask(id, photos[0], editor.call)).statusCode).toBe(200);
    expect((await w.someone.call.get(orderRoutes.photos(id))).statusCode).toBe(403);
    // asked and never said to have arrived: not served
    expect(await listed(orderRoutes.photos(id), w.viewer.call)).toEqual([]);
    expect((await sent(id, photos[0], editor.call)).statusCode).toBe(200);
    expect((await sent(id, photos[0], editor.call)).statusCode).toBe(200);
    expect(await listed(orderRoutes.photos(id), w.viewer.call)).toEqual(photos);
  });

  it('are sent to their own draft by whoever may only create, and the order says who made it only for a photo', async () => {
    const { w, ask, sent } = await taking();
    const maker = await w.t.staff('MAKER', { own: { 'orders.canCreate': true } });
    const photos = [newId()];
    const own = await w.made({ lines: [], noLines: true, message: { photos } }, maker.call);
    expect((await ask(own.record.id, photos[0], maker.call)).statusCode).toBe(200);
    expect((await sent(own.record.id, photos[0], maker.call)).statusCode).toBe(200);
    expect(await w.storedOrder(own.record.id)).toHaveProperty('madeBy');
    const words = await w.made({ message: { text: 'ba cái' } }, maker.call);
    expect(await w.storedOrder(words.record.id)).not.toHaveProperty('madeBy');
    const plain = await w.made({}, maker.call);
    expect(await w.storedOrder(plain.record.id)).not.toHaveProperty('madeBy');
    // an order stored with none takes a photo from whoever may edit alone
    const older = await w.made({ lines: [], noLines: true, message: { text: 'x' } });
    const added = newId();
    const saved = await w.office.call.send('PUT', orderRoutes.one(older.record.id), {
      ...w.resaveBody({ lines: [], noLines: true, message: { photos: [added] } }),
      version: older.v,
    });
    expect(saved.statusCode).toBe(200);
    expect((await ask(older.record.id, added, maker.call)).statusCode).toBe(403);
    expect((await sent(older.record.id, added, maker.call)).statusCode).toBe(403);
  });

  it('of a confirmed order are sent by whoever may edit it, until its delivery is started', async () => {
    const { w, ask, sent, drafted, arrive, confirm } = await taking();
    const maker = await w.t.staff('MAKER', { own: { 'orders.canCreate': true } });
    const one = await w.t.staff('DRV-D', { department: { 'deliveries.canDeliver': true } });
    const { doc, id, photos } = await drafted();
    await arrive(id, photos[0]);
    expect((await confirm(id, doc.v)).statusCode).toBe(200);
    const added = newId();
    expect((await ask(id, added, maker.call)).statusCode).toBe(403);
    expect((await ask(id, added)).statusCode).toBe(200);
    expect((await sent(id, added, maker.call)).statusCode).toBe(403);
    expect((await sent(id, added)).statusCode).toBe(200);
    expect((await ask(id, photos[0])).statusCode).toBe(409);
    const given = w.orderDoc(
      await w.office.call.send(
        'POST',
        orderRoutes.send(id),
        w.sendBody({ v: (await w.read(DAY, id)).v, record: doc.record }, one),
      ),
    );
    expect((await ask(id, newId())).statusCode).toBe(200);
    const later = newId();
    expect((await ask(id, later)).statusCode).toBe(200);
    const note = given.record.request!.id;
    const started = await one.call.send('POST', deliveryRoutes.status(note), {
      version: (await w.requestDoc(note)).v,
      status: 'left',
    });
    expect(started.statusCode).toBe(200);
    expect((await ask(id, newId())).statusCode).toBe(400);
    expect((await sent(id, later)).statusCode).toBe(400);
  });

  it('changed alone by a correction take a packed order back, reach a note with no lines and no other', async () => {
    const { w, ask, sent, drafted, arrive, listed } = await taking();
    await putPart(w.t.client, w.t.id, 'config', {
      name: 'Shop',
      colour: '#2f7d6d',
      languages: ['vi'],
      defaultLanguage: 'vi',
      orderByMessage: true,
      repackOnCorrect: true,
    });
    const one = await w.t.staff('DRV-E', { department: { 'deliveries.canDeliver': true } });
    /** An order with one photo, given and pressed two steps on. */
    const packed = async (over?: object) => {
      const made = over ? null : await drafted();
      const photos = made?.photos ?? [newId()];
      const doc = made?.doc ?? (await w.made({ ...over, message: { photos } }));
      const id = doc.record.id;
      await arrive(id, photos[0]);
      const given = w.orderDoc(await w.give(doc, {}, w.office.call, one));
      for (const status of ['accepted', 'ready']) {
        const pressed = await w.office.call.send('POST', orderRoutes.status(id), {
          version: (await w.read(DAY, id)).v,
          status,
        });
        expect(pressed.statusCode).toBe(200);
      }
      return { id, photos, note: given.record.request!.id };
    };
    const correct = async (id: string, body: object, version?: string) =>
      w.office.call.send('PUT', orderRoutes.correct(id), {
        version: version ?? (await w.read(DAY, id)).v,
        ...body,
      });

    const bare = await packed();
    const added = newId();
    const changed = { lines: [], noLines: true, message: { photos: [added] } };
    const version = (await w.read(DAY, bare.id)).v;
    expect((await w.read(DAY, bare.id)).record).toHaveProperty('status', 'ready');
    const refused = await correct(bare.id, changed, version);
    expect(refused.statusCode).toBe(400);
    expect(detailsOf(refused)).toBe(PHOTOS_UNSENT);
    expect((await ask(bare.id, added)).statusCode).toBe(200);
    expect((await sent(bare.id, added)).statusCode).toBe(200);
    expect((await correct(bare.id, changed, version)).statusCode).toBe(200);
    expect(await w.storedOrder(bare.id)).toMatchObject({ message: changed.message });
    expect(await w.storedOrder(bare.id)).not.toHaveProperty('status');
    expect(await listed(deliveryRoutes.messagePhotos(bare.note))).toEqual([added]);
    expect((await correct(bare.id, changed, version)).statusCode).toBe(200);

    const lined = await packed({});
    const { lines } = await w.storedOrder(lined.id);
    const kept = lines.map(({ productId, quantity }) => ({ productId, quantity }));
    const swapped = newId();
    expect(await listed(deliveryRoutes.messagePhotos(lined.note))).toEqual([]);
    const moved = await correct(lined.id, { lines: kept, message: { photos: [...lined.photos] } });
    expect(moved.statusCode).toBe(200);
    expect((await w.read(DAY, lined.id)).record).toHaveProperty('status', 'ready');
    expect(
      (await correct(lined.id, { lines: kept, message: { photos: [swapped] } })).statusCode,
    ).toBe(400);
  });

  it('off, a save may name no photo the order does not hold already', async () => {
    const { w, drafted } = await taking();
    const { doc, id, photos } = await drafted();
    await putPart(w.t.client, w.t.id, 'config', {
      name: 'Shop',
      colour: '#2f7d6d',
      languages: ['vi'],
      defaultLanguage: 'vi',
    });
    const save = (over: object) =>
      w.office.call.send('PUT', orderRoutes.one(id), {
        ...w.resaveBody({ lines: [], noLines: true, ...over }),
        version: doc.v,
      });
    const added = await save({ message: { photos: [...photos, newId()] } });
    expect(added.statusCode).toBe(400);
    expect(detailsOf(added)).toBe(NO_LINES_REFUSED);
    expect((await save({ message: { photos } })).statusCode).toBe(200);
  });

  it('off, gives no first address to a confirmed order that holds no message', async () => {
    const { w, ask } = await taking();
    const made = await w.made();
    expect(
      (await w.office.call.send('POST', orderRoutes.confirm(made.record.id), { version: made.v }))
        .statusCode,
    ).toBe(200);
    expect((await ask(made.record.id, newId())).statusCode).toBe(200);
    await putPart(w.t.client, w.t.id, 'config', {
      name: 'Shop',
      colour: '#2f7d6d',
      languages: ['vi'],
      defaultLanguage: 'vi',
    });
    const refused = await ask(made.record.id, newId());
    expect(refused.statusCode).toBe(400);
    expect(detailsOf(refused)).toBe(NO_LINES_REFUSED);
  });

  it('takes only a photo the draft names, never the eleventh, and never overwrites one that arrived', async () => {
    const { w, ask, sent, drafted, arrive } = await taking();
    const { id, photos } = await drafted(10);
    const eleventh = newId();
    const refused = await w.office.call.send('POST', ROUTES.orders, {
      ...w.body(),
      lines: [],
      noLines: true,
      message: { photos: [...photos, eleventh] },
    });
    expect(refused.statusCode).toBe(400);
    expect((await ask(id, eleventh)).statusCode).toBe(400);
    expect((await sent(id, eleventh)).statusCode).toBe(400);
    expect((await ask(id, photos[0], w.office.call, { bytes: 600 * 1024 + 1 })).statusCode).toBe(
      400,
    );
    await arrive(id, photos[0]);
    const again = await ask(id, photos[0]);
    expect(again.statusCode).toBe(409);
    expect(detailsOf(again)).toBe(PHOTO_ARRIVED);
  });

  it('answers another order’s photo with a 404, and serves it to nobody through this one', async () => {
    const { w, ask, sent, drafted, arrive, listed } = await taking();
    const first = await drafted();
    await arrive(first.id, first.photos[0]);
    const other = await w.made({
      lines: [],
      noLines: true,
      message: { photos: first.photos },
    });
    expect((await ask(other.record.id, first.photos[0])).statusCode).toBe(404);
    expect((await sent(other.record.id, first.photos[0])).statusCode).toBe(404);
    expect(await listed(orderRoutes.photos(other.record.id))).toEqual([]);
  });

  it('confirms no order while a photo it names has not arrived', async () => {
    const { ask, drafted, arrive, confirm } = await taking();
    const { doc, id, photos } = await drafted(2);
    await arrive(id, photos[0]);
    await ask(id, photos[1]);
    const refused = await confirm(id, doc.v);
    expect(refused.statusCode).toBe(400);
    expect(detailsOf(refused)).toBe(PHOTOS_UNSENT);
    await arrive(id, photos[1]);
    expect((await confirm(id, doc.v)).statusCode).toBe(200);
  });

  it('are read on a note by the office and its own driver, never another, and a note with lines names none', async () => {
    const { w, drafted, arrive, confirm, listed } = await taking();
    const one = await w.t.staff('DRV-A', { department: { 'deliveries.canDeliver': true } });
    const two = await w.t.staff('DRV-B', { department: { 'deliveries.canDeliver': true } });
    const { doc, id, photos } = await drafted();
    await arrive(id, photos[0]);
    expect((await confirm(id, doc.v)).statusCode).toBe(200);
    const given = await w.office.call.send(
      'POST',
      orderRoutes.send(id),
      w.sendBody({ v: (await w.read(DAY, id)).v, record: doc.record }, one),
    );
    const note = w.orderDoc(given).record.request!.id;
    const url = deliveryRoutes.messagePhotos(note);
    expect(await listed(url)).toEqual(photos);
    expect(await listed(url, one.call)).toEqual(photos);
    expect((await two.call.get(url)).statusCode).toBe(403);
    expect((await w.someone.call.get(url)).statusCode).toBe(403);
    const typed = await w.made({ message: { photos: [newId()] } });
    await arrive(typed.record.id, typed.record.message!.photos![0]);
    const lined = w.orderDoc(await w.give(typed, {}, w.office.call, one)).record.request!.id;
    expect(await listed(deliveryRoutes.messagePhotos(lined))).toEqual([]);
  });

  it('are neither asked for nor served where no store is configured', async () => {
    const { w, ask, sent, drafted, listed } = await taking({ photoStore: null });
    const { id, photos } = await drafted();
    expect((await ask(id, photos[0])).statusCode).toBe(503);
    // nothing arrived, so there is nothing to sign
    expect(await listed(orderRoutes.photos(id))).toEqual([]);
    expect((await sent(id, photos[0])).statusCode).toBe(400);
    // one that arrived while there was a store cannot be served without it
    const storage = tenantStorage(w.t.client, w.t.id);
    const filing = {
      orderId: id,
      id: photos[0],
      env: 'local',
      code: 'shop',
      day: DAY,
      type: 'image/jpeg' as const,
      bytes: 10,
      by: { id: null, code: null, name: 'root' },
      receivedAt: 1,
    };
    await filePhoto(storage, filing, () => undefined);
    await markArrived(storage, id, photos[0]);
    expect((await w.office.call.get(orderRoutes.photos(id))).statusCode).toBe(503);
  });

  it('are none on an order with no message, nor on its note, and it is confirmed as before', async () => {
    const { w, listed } = await taking();
    const one = await w.t.staff('DRV-C', { department: { 'deliveries.canDeliver': true } });
    const plain = await w.made();
    expect(await listed(orderRoutes.photos(plain.record.id))).toEqual([]);
    const given = w.orderDoc(await w.give(plain, {}, w.office.call, one));
    expect(await listed(deliveryRoutes.messagePhotos(given.record.request!.id))).toEqual([]);
    const nowhere = newFiledId('deliveries', DAY, newId());
    expect((await w.office.call.get(deliveryRoutes.messagePhotos(nowhere))).statusCode).toBe(404);
  });

  it('keep their ids in the log, and no address', async () => {
    const logged: ActivityEntry[] = [];
    const { drafted, arrive } = await taking({ activity: logTo(logged) });
    const { id, photos } = await drafted();
    await arrive(id, photos[0]);
    const lines = JSON.stringify(logged);
    expect(logged.map(({ action }) => action)).toContain('order.photo');
    expect(lines).toContain(photos[0]);
    expect(lines).not.toContain('X-Amz');
  });
});

describe('a photo of what a customer sent, past the time its company keeps photos', () => {
  it('has no address on the order nor on its note, and one within the time or where no time was chosen', async () => {
    let day = vietnamAt(DAY, '12:00');
    const { w, drafted, arrive } = await taking({ today: () => day });
    const one = await w.t.staff('DRV-O', { department: { 'deliveries.canDeliver': true } });
    const { doc, id, photos } = await drafted();
    await arrive(id, photos[0]);
    const given = w.orderDoc(await w.give(doc, {}, w.office.call, one));
    const read = async (on: string) => {
      day = vietnamAt(on, '12:00');
      const both = [];
      for (const url of [
        orderRoutes.photos(id),
        deliveryRoutes.messagePhotos(given.record.request!.id),
      ]) {
        const reply = await w.office.call.get(url);
        expect(reply.statusCode).toBe(200);
        both.push(...messagePhotosReplySchema.parse(reply.json()).photos);
      }
      return both;
    };
    const signed = { id: photos[0], url: expect.stringContaining('/order/') as string };

    expect(await read('2040-01-01')).toEqual([signed, signed]);
    await putPart(w.t.client, w.t.id, 'config', {
      name: 'Shop',
      colour: '#2f7d6d',
      languages: ['vi'],
      defaultLanguage: 'vi',
      orderByMessage: true,
      photoYears: 1,
    });
    const old = { id: photos[0], old: true };
    expect(await read('2027-10-28')).toEqual([signed, signed]);
    expect(await read('2027-10-29')).toEqual([old, old]);
  });
});
