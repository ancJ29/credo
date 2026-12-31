import {
  type ActivityEntry,
  AUTH_HEADER,
  CLIENT_HEADER,
  CStorageError,
  type CStorageClient,
  customerRoutes,
  deliveryRoutes,
  MEMO_DELETE_MS,
  MEMO_LATE,
  MEMOS_FULL,
  MEMOS_MAX,
  MEMOS_OFF,
  orderRoutes,
  type OrderDoc,
  ROUTES,
  savedDeliverySchema,
  savedOrderSchema,
  storedOrdersSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, deliverWithPhoto, logTo, ordersTenant, PHOTO_ASK } from '../../tests/orders';
import { putPart } from '../../tests/settings';
import { startingConfig } from '../records/clients';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const WORDS = 'Thiếu áo đen, kho báo chiều có';

/** A company that keeps memos, with every line its log writes and every entry it sends kept. */
async function shop(wrap?: (client: CStorageClient) => CStorageClient) {
  const lines: string[] = [];
  const logged: ActivityEntry[] = [];
  const o = await ordersTenant(cs, {
    logger: { level: 'trace', stream: { write: (line: string) => void lines.push(line) } },
    activity: logTo(logged),
    ...(wrap ? { wrap } : {}),
  });
  const set = (on: boolean) =>
    putPart(o.t.client, o.t.id, 'config', {
      ...startingConfig('Acme'),
      ...(on ? { orderMemos: true } : {}),
    });
  await set(true);
  type Call = Pick<typeof o.office.call, 'send'>;
  const write = (
    doc: { record: { id: string } },
    over: { id?: string; text?: string } = {},
    call: Call = o.office.call,
  ) => call.send('POST', orderRoutes.memos(doc.record.id), { id: newId(), text: WORDS, ...over });
  const remove = (doc: { record: { id: string } }, memo: string, call: Call = o.office.call) =>
    call.send('DELETE', orderRoutes.memo(doc.record.id, memo));
  /** The order's entry as the store holds it. */
  const entry = async (id: string): Promise<OrderDoc> => {
    const held = (await o.t.client.getRecord(o.t.keys.orders(DAY)))!;
    return storedOrdersSchema.parse(held.data).records.find(({ record }) => record.id === id)!;
  };
  const texts = async (id: string) => (await entry(id)).memos?.map((memo) => memo.text) ?? [];
  return { ...o, set, write, remove, entry, texts, lines, logged };
}

const doc = (reply: { statusCode: number; json: () => unknown }) => {
  expect(reply.statusCode).toBe(200);
  return savedOrderSchema.parse(reply.json());
};
const refused = (reply: { statusCode: number; json: () => unknown }, detail: string) => {
  expect(reply.statusCode).toBe(400);
  expect(reply.json()).toMatchObject({ details: detail });
};

describe('A memo written on an order', () => {
  it('leaves the order’s version, so a press made before it was read still lands, and both stand', async () => {
    const s = await shop();
    const read = await s.made();

    const written = doc(await s.write(read, {}, s.viewer.call));

    expect(written.v).toBe(read.v);
    expect(written.request).toBeNull();
    expect(written.memos).toMatchObject([{ text: WORDS, by: { code: 'VIEWER' } }]);
    const pressed = doc(
      await s.office.call.send('POST', orderRoutes.confirm(read.record.id), { version: read.v }),
    );
    expect(pressed.record.state).toBe('confirmed');
    expect(pressed.v).not.toBe(read.v);
    expect(pressed.memos?.map((memo) => memo.text)).toEqual([WORDS]);
    expect(await s.texts(read.record.id)).toEqual([WORDS]);
    // a press over an older version is met with the order as it stands, memos and all
    const met = await s.office.call.send('POST', orderRoutes.cancel(read.record.id), {
      version: read.v,
    });
    expect(met.statusCode).toBe(409);
    expect(met.body).toContain(WORDS);
  });

  it('lands beside another written at the same time', async () => {
    const s = await shop();
    const order = await s.made();

    const both = await Promise.all([
      s.write(order, { text: 'một' }),
      s.write(order, { text: 'hai' }, s.viewer.call),
    ]);

    expect(both.map((reply) => reply.statusCode)).toEqual([200, 200]);
    expect((await s.texts(order.record.id)).sort()).toEqual(['hai', 'một']);
  });

  it('is one memo and one entry when its id is sent again, and its words are in no entry and no log line', async () => {
    const s = await shop();
    const order = await s.made();
    const id = newId();

    doc(await s.write(order, { id }));
    const again = doc(await s.write(order, { id, text: 'khác' }));

    expect(again.memos?.map((memo) => memo.text)).toEqual([WORDS]);
    const entries = s.logged.filter(({ action }) => action === 'order.memo');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ targetId: order.record.id, memo: { outcome: 'saved' } });
    expect(JSON.stringify(s.logged)).not.toContain(WORDS);
    expect(s.lines.join('')).not.toContain(WORDS);
  });

  it('is taken in every state of the order, and keeps the order as it was', async () => {
    const s = await shop();
    const driver = await s.t.staff('DRV-3', { own: { 'deliveries.canDeliver': true } });
    const sent = await s.confirmed(await s.made(), driver);
    await deliverWithPhoto(driver.call, sent.record.request!.id, sent.request!.v);
    const orders = [
      await s.made(),
      await s.confirmed(await s.made()),
      sent,
      await s.cancelled(await s.made()),
    ];
    for (const order of orders) {
      const before = await s.entry(order.record.id);
      doc(await s.write(order));
      const after = await s.entry(order.record.id);
      expect([after.v, after.record]).toEqual([before.v, before.record]);
      expect(after.memos).toHaveLength(1);
    }
  });

  it('is refused with the setting off and past the most an order keeps', async () => {
    const s = await shop();
    const order = await s.made();
    for (let n = 0; n < MEMOS_MAX; n += 1) doc(await s.write(order, { text: `${n}` }));

    refused(await s.write(order), MEMOS_FULL);
    await s.set(false);
    refused(await s.write(await s.made()), MEMOS_OFF);
    expect(await s.texts(order.record.id)).toHaveLength(MEMOS_MAX);
  });

  it('is of its own company alone', async () => {
    const s = await shop();
    const other = await shop();
    const order = await s.made();

    expect((await other.write(order)).statusCode).toBe(404);
    expect((await other.remove(order, newId())).statusCode).toBe(404);
  });
});

describe('A memo whose answer from the store is lost', () => {
  /** A shop whose next write of orders lands and is not answered, `meanwhile` made before it is looked for. */
  async function losing() {
    let next: (() => Promise<unknown>) | null = null;
    const s = await shop((client) => ({
      ...client,
      async putRecord(key, data, ifTag) {
        const put = await client.putRecord(key, data, ifTag);
        const meanwhile = next;
        if (!meanwhile || !key.includes('.orders.')) return put;
        next = null;
        await meanwhile();
        throw new CStorageError(null, 'c-storage did not answer');
      },
    }));
    return { ...s, lose: (meanwhile: () => Promise<unknown>) => void (next = meanwhile) };
  }
  const entered = (logged: ActivityEntry[], action: string) =>
    logged.filter((one) => one.action === action).map(({ memo }) => memo.outcome);

  it('is known as written by its own id where a colleague’s has landed meanwhile', async () => {
    const s = await losing();
    const order = await s.made();
    s.lose(async () => doc(await s.write(order, { text: 'của bạn' }, s.viewer.call)));

    doc(await s.write(order, { text: 'của tôi' }));

    expect((await s.texts(order.record.id)).sort()).toEqual(['của bạn', 'của tôi']);
    expect(entered(s.logged, 'order.memo')).toEqual(['saved', 'saved']);
  });

  it('is known as deleted where it was the order’s only one', async () => {
    const s = await losing();
    const order = await s.made();
    const id = newId();
    doc(await s.write(order, { id }));
    s.lose(() => Promise.resolve());

    doc(await s.remove(order, id));

    expect(await s.texts(order.record.id)).toEqual([]);
    expect(entered(s.logged, 'order.memoDelete')).toEqual(['saved']);
  });

  it('is known as deleted by its own id gone where a colleague’s has landed meanwhile', async () => {
    const s = await losing();
    const order = await s.made();
    const id = newId();
    doc(await s.write(order, { id }));
    s.lose(async () => doc(await s.write(order, { text: 'của bạn' }, s.viewer.call)));

    doc(await s.remove(order, id));

    expect(await s.texts(order.record.id)).toEqual(['của bạn']);
    expect(entered(s.logged, 'order.memoDelete')).toEqual(['saved']);
  });
});

describe('A memo deleted', () => {
  it('goes whole for its writer up to 5 minutes by the server’s clock, and no later', async () => {
    const s = await shop();
    const order = await s.made();
    const first = newId();
    const second = newId();
    doc(await s.write(order, { id: first }, s.viewer.call));
    doc(await s.write(order, { id: second, text: 'hai' }, s.viewer.call));

    s.t.time.advance(MEMO_DELETE_MS);
    await s.set(false);
    const gone = doc(await s.remove(order, first, s.viewer.call));

    expect(gone.v).toBe(order.v);
    expect(gone.memos?.map((memo) => memo.id)).toEqual([second]);
    // gone already: answered as it stands, with no entry
    doc(await s.remove(order, first, s.viewer.call));
    expect(s.logged.filter(({ action }) => action === 'order.memoDelete')).toHaveLength(1);
    expect(JSON.stringify(s.logged)).not.toContain(WORDS);
    s.t.time.advance(1000);
    refused(await s.remove(order, second, s.viewer.call), MEMO_LATE);
    expect(await s.texts(order.record.id)).toEqual(['hai']);
  });

  it('leaves no field on an order that holds none', async () => {
    const s = await shop();
    const order = await s.made();
    const id = newId();
    doc(await s.write(order, { id }));

    const gone = doc(await s.remove(order, id));

    expect(gone).not.toHaveProperty('memos');
    expect(await s.entry(order.record.id)).not.toHaveProperty('memos');
  });

  it('is its writer’s alone: another person and the owner are refused', async () => {
    const s = await shop();
    const order = await s.made();
    const id = newId();
    doc(await s.write(order, { id }, s.viewer.call));

    expect((await s.remove(order, id, s.office.call)).statusCode).toBe(403);
    expect((await s.remove(order, id, s.t.rootCall)).statusCode).toBe(403);
    expect(await s.texts(order.record.id)).toEqual([WORDS]);
  });
});

describe('A customer’s link and a log', () => {
  it('hold no word of a memo', async () => {
    const s = await shop();
    await putPart(s.t.client, s.t.id, 'config', {
      ...startingConfig('Acme'),
      orderMemos: true,
      orderByMessage: true,
      customerTracking: { on: true },
    });
    const order = await s.confirmed(await s.made());
    doc(await s.write(order));
    const link = await s.office.call.send('POST', customerRoutes.link(s.ids.anh));
    const handle = link.json<{ link: string }>().link.split('#')[1];

    const tracked = await s.t.app.app.inject({
      method: 'GET',
      url: ROUTES.track,
      headers: { [CLIENT_HEADER]: s.t.code, [AUTH_HEADER]: handle },
    });

    expect(tracked.statusCode).toBe(200);
    expect(tracked.body).toContain(order.record.number);
    expect(tracked.body).not.toContain(WORDS);
    expect(s.lines.join('')).not.toContain(WORDS);
  });
});

describe('A person who may not see orders', () => {
  it('is sent no word of a memo by their report of a delivery, pressed once or again, and may write none', async () => {
    const s = await shop();
    const driver = await s.t.staff('DRV-3', { own: { 'deliveries.canDeliver': true } });
    const done = await s.confirmed(await s.made(), driver);
    const failed = await s.confirmed(await s.made(), driver);
    doc(await s.write(done));
    doc(await s.write(failed));
    const id = done.record.request!.id;
    await driver.call.send('POST', deliveryRoutes.photoAddress(id), PHOTO_ASK);
    const deliver = () =>
      driver.call.send('POST', deliveryRoutes.deliver(id), { version: done.request!.v });
    const fail = () =>
      driver.call.send('POST', deliveryRoutes.fail(failed.record.request!.id), {
        version: failed.request!.v,
        reason: 'Khách đi vắng',
      });

    const replies = [await deliver(), await deliver(), await fail(), await fail()];
    // the report that writes the order answers none of it to a driver who may not see orders
    for (const written of [replies[0], replies[2]]) {
      expect(savedDeliverySchema.parse(written.json()).order).toBeNull();
    }
    for (const reply of replies) {
      expect(reply.statusCode).toBe(200);
      expect(reply.body).not.toContain(WORDS);
      expect(reply.body).not.toContain('"memos"');
    }
    expect((await s.write(done, {}, driver.call)).statusCode).toBe(403);
    expect(await s.texts(done.record.id)).toEqual([WORDS]);
    // the delivery notes and the log hold none
    expect(JSON.stringify(await s.deliveriesOn(DAY))).not.toContain(WORDS);
    expect(JSON.stringify(s.logged)).not.toContain(WORDS);
  });
});
