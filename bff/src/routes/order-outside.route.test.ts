import {
  type ActivityEntry,
  newFiledId,
  orderRoutes,
  savedOrderSchema,
  type OrderDoc,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId, newVersion } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { DAY, logTo, ordersTenant } from '../../tests/orders';
import { putPart } from '../../tests/settings';
import { DEMO_WAREHOUSE_LINE } from '@credo/shared/demo';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const COUNTER = { how: 'counter' } as const;
const CARRIER = { how: 'carrier', carrier: 'Giao Hàng Nhanh', code: 'GHN-123' } as const;

/** A tenant, an order confirmed with no driver and day, and the two presses of "Giao ngoài" over a version. */
async function outsideTenant(logged: ActivityEntry[] = []) {
  const w = await ordersTenant(cs, { activity: logTo(logged) });
  const alone = async () => {
    const draft = await w.made();
    return w.orderDoc(
      await w.office.call.send('POST', orderRoutes.confirm(draft.record.id), { version: draft.v }),
    );
  };
  const out = (doc: { v: string; record: { id: string } }, outside: object, call = w.office.call) =>
    call.send('POST', orderRoutes.outside(doc.record.id), { version: doc.v, outside });
  const done = (doc: { v: string; record: { id: string } }, call = w.office.call) =>
    call.send('POST', orderRoutes.outsideDone(doc.record.id), { version: doc.v });
  return { w, alone, out, done };
}

describe('An order handed over outside', () => {
  it('at the counter is delivered at once, with no delivery made and one audit entry', async () => {
    const logged: ActivityEntry[] = [];
    const { w, alone, out } = await outsideTenant(logged);
    const confirmed = await alone();

    const reply = await out(confirmed, COUNTER);

    expect(reply.statusCode).toBe(200);
    const doc = savedOrderSchema.parse(reply.json());
    expect(doc.record).toMatchObject({ state: 'fulfilled', outside: COUNTER, request: null });
    expect(doc.record).not.toHaveProperty('status');
    expect(reply.json<{ request: unknown }>().request).toBeNull();
    expect(await w.storedOrder(confirmed.record.id)).toEqual(doc.record);
    expect(await w.dueOn(DAY)).toEqual([]);
    const entries = logged.filter(({ action }) => action === 'order.outside');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ targetId: confirmed.record.id, memo: { outcome: 'saved' } });
  });

  it('with a carrier is sent, landing on "Đã gửi", and is delivered by a press of its own with no driver', async () => {
    const logged: ActivityEntry[] = [];
    const { w, alone, out, done } = await outsideTenant(logged);
    const confirmed = await alone();

    const sent = await out(confirmed, CARRIER);

    expect(sent.statusCode).toBe(200);
    const doc = savedOrderSchema.parse(sent.json());
    expect(doc.record).toMatchObject({
      state: 'confirmed',
      status: 'left',
      outside: CARRIER,
      request: null,
    });
    // pressed again before its answer: as it stands
    const again = await out(confirmed, CARRIER);
    expect(again.statusCode).toBe(200);
    expect(savedOrderSchema.parse(again.json()).record).toEqual(doc.record);

    const finished = await done(doc);

    expect(finished.statusCode).toBe(200);
    expect(savedOrderSchema.parse(finished.json()).record).toMatchObject({
      state: 'fulfilled',
      outside: CARRIER,
    });
    expect(await w.storedOrder(confirmed.record.id)).not.toHaveProperty('status');
    const delivered = await done(doc);
    expect(delivered.statusCode).toBe(200);
    expect(logged.filter(({ action }) => action === 'order.outside-done')).toHaveLength(1);
    expect(await w.dueOn(DAY)).toEqual([]);
  });

  it('with a carrier keeps its step where the company holds no "Đã gửi" in the confirmed stage, until the finish', async () => {
    const { w, alone, out, done } = await outsideTenant();
    await putPart(w.t.client, w.t.id, 'line', {
      ...DEMO_WAREHOUSE_LINE,
      left: { note: DEMO_WAREHOUSE_LINE.left!.note },
      stock: { hold: 'confirmed', out: 'delivered' },
    });
    const confirmed = await alone();
    const prepared = await w.office.call.send('POST', orderRoutes.status(confirmed.record.id), {
      version: confirmed.v,
      status: 'prepared',
    });
    expect(prepared.statusCode).toBe(200);

    const sent = await out(savedOrderSchema.parse(prepared.json()), CARRIER);

    expect(sent.statusCode).toBe(200);
    const doc = savedOrderSchema.parse(sent.json());
    expect(doc.record).toMatchObject({ state: 'confirmed', status: 'prepared', outside: CARRIER });
    expect((await done(doc)).statusCode).toBe(200);
    expect(await w.storedOrder(confirmed.record.id)).toMatchObject({ state: 'fulfilled' });
  });

  it('answers 409 to an order not offered it: a draft, one with a delivery, one delivered or sent already, and a finish of an order not sent with a carrier', async () => {
    const { w, alone, out, done } = await outsideTenant();
    const draft = await w.made();
    const given = await w.confirmed(await w.made());
    const counter = await alone();
    const counted = savedOrderSchema.parse((await out(counter, COUNTER)).json());
    const carrier = await alone();
    const sent = savedOrderSchema.parse((await out(carrier, CARRIER)).json());
    const plain = await alone();

    const replies = await Promise.all([
      out(draft, COUNTER),
      out(given, COUNTER),
      out(counted, COUNTER),
      out(sent, COUNTER),
      out({ ...plain, v: newVersion() }, COUNTER),
      done(plain),
      done({ ...plain, v: newVersion() }),
      done(counted),
      done(draft),
    ]);

    expect(replies.map((reply) => reply.statusCode)).toEqual(Array(9).fill(409));
    expect(replies[4].json<{ current: OrderDoc }>().current.record).toEqual(
      await w.storedOrder(plain.record.id),
    );
    expect(await w.storedOrder(plain.record.id)).not.toHaveProperty('outside');
  });

  it('is refused the give and the correction, and is dropped by the reopen, which makes a draft of it again', async () => {
    const { w, alone, out } = await outsideTenant();
    const sent = savedOrderSchema.parse((await out(await alone(), CARRIER)).json());

    const give = await w.office.call.send(
      'POST',
      orderRoutes.send(sent.record.id),
      w.sendBody(sent),
    );
    expect(give.statusCode).toBe(409);

    const back = await w.office.call.send('POST', orderRoutes.reopen(sent.record.id), {
      version: sent.v,
    });
    expect(back.statusCode).toBe(200);
    const draft = savedOrderSchema.parse(back.json());
    expect(draft.record).toMatchObject({ state: 'draft' });
    expect(draft.record).not.toHaveProperty('outside');
    expect(await w.storedOrder(sent.record.id)).not.toHaveProperty('outside');
  });

  it('is for whoever may edit orders: 401 unsigned, 403 to a person who may only see them and to one with no right, 404 to an order that is not there, 400 to a body with no version, a way that is none, a carrier with no name or one too long', async () => {
    const { w, alone } = await outsideTenant();
    const confirmed = await alone();
    const url = orderRoutes.outside(confirmed.record.id);
    const doneUrl = orderRoutes.outsideDone(confirmed.record.id);
    const body = { version: confirmed.v, outside: COUNTER };

    const unsigned = await w.t.app.inject({ method: 'POST', url, payload: body });
    const unsignedDone = await w.t.app.inject({
      method: 'POST',
      url: doneUrl,
      payload: { version: confirmed.v },
    });
    const refused = await Promise.all(
      [w.viewer, w.someone].flatMap((one) => [
        one.call.send('POST', url, body),
        one.call.send('POST', doneUrl, { version: confirmed.v }),
        one.call.send('POST', orderRoutes.carrier(confirmed.record.id), {
          version: confirmed.v,
          outside: CARRIER,
        }),
      ]),
    );
    const unknown = await w.office.call.send(
      'POST',
      orderRoutes.outside(newFiledId('orders', DAY, newId())),
      body,
    );
    const bad = await Promise.all([
      w.office.call.send('POST', url, { outside: COUNTER }),
      w.office.call.send('POST', url, { version: confirmed.v }),
      w.office.call.send('POST', url, { ...body, outside: { how: 'post' } }),
      w.office.call.send('POST', url, { ...body, outside: { how: 'carrier', carrier: '  ' } }),
      w.office.call.send('POST', url, {
        ...body,
        outside: { how: 'carrier', carrier: 'x'.repeat(81) },
      }),
      w.office.call.send('POST', url, { ...body, extra: true }),
      w.office.call.send('POST', doneUrl, {}),
    ]);

    expect(unsigned.statusCode).toBe(401);
    expect(unsignedDone.statusCode).toBe(401);
    expect(refused.map((reply) => reply.statusCode)).toEqual(Array(6).fill(403));
    expect(unknown.statusCode).toBe(404);
    expect(bad.map((reply) => reply.statusCode)).toEqual(Array(7).fill(400));
    expect(await w.storedOrder(confirmed.record.id)).not.toHaveProperty('outside');
  });
});

describe('The carrier and code of an order sent, put right', () => {
  const mend = (
    doc: { v: string; record: { id: string } },
    outside: object,
    call: Awaited<ReturnType<typeof outsideTenant>>['w']['office']['call'],
  ) => call.send('POST', orderRoutes.carrier(doc.record.id), { version: doc.v, outside });

  it('changes them while the order waits, adds a code sent with none, and writes one line each', async () => {
    const logged: ActivityEntry[] = [];
    const { w, alone, out } = await outsideTenant(logged);
    const none = { how: 'carrier', carrier: 'Chành xe' } as const;
    const sent = savedOrderSchema.parse((await out(await alone(), none)).json());

    const reply = await mend(sent, { ...CARRIER, code: '  GHN-9 ' }, w.office.call);

    expect(reply.statusCode).toBe(200);
    const doc = savedOrderSchema.parse(reply.json());
    expect(doc.record).toMatchObject({ state: 'confirmed', status: sent.record.status });
    expect(doc.record.outside).toEqual({ ...CARRIER, code: 'GHN-9' });
    expect(await w.storedOrder(sent.record.id)).toEqual(doc.record);
    // pressed again before its answer, or with nothing changed: as it stands
    for (const version of [sent, doc]) {
      const again = await mend(version, doc.record.outside!, w.office.call);
      expect(again.statusCode).toBe(200);
      expect(savedOrderSchema.parse(again.json()).v).toBe(doc.v);
    }
    const entries = logged.filter(({ action }) => action === 'order.carrier');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      targetId: sent.record.id,
      memo: { outcome: 'saved', before: { outside: none }, after: { outside: doc.record.outside } },
    });
  });

  it('refuses a moved version, an order delivered or not sent with a carrier, and words out of bounds', async () => {
    const { w, alone, out, done } = await outsideTenant();
    const confirmed = await alone();
    expect((await mend(confirmed, CARRIER, w.office.call)).statusCode).toBe(409);
    const sent = savedOrderSchema.parse((await out(confirmed, CARRIER)).json());
    const other = { how: 'carrier', carrier: 'Xe khác' } as const;

    expect((await mend({ ...sent, v: confirmed.v }, other, w.office.call)).statusCode).toBe(409);
    for (const bad of [
      { how: 'counter' },
      { how: 'carrier', carrier: '  ' },
      { how: 'carrier', carrier: 'x'.repeat(81) },
      { ...other, code: 'x'.repeat(61) },
    ]) {
      expect((await mend(sent, bad, w.office.call)).statusCode).toBe(400);
    }
    const delivered = savedOrderSchema.parse((await done(sent)).json());
    expect((await mend(delivered, other, w.office.call)).statusCode).toBe(409);
    expect((await w.storedOrder(confirmed.record.id))?.outside).toEqual(CARRIER);
  });
});
